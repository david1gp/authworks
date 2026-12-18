import { createEffect } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"

import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import { productionStepUpRefusalIs } from "../../../ui/production/productionStepUpRefusalIs.js"
import type { User } from "../../users/public/userSchema.js"
import type {
  ImpersonationAdminAdapter,
  ImpersonationAdminEligibility,
  ImpersonationAdminOrganizationOption,
  ImpersonationAdminSession,
} from "./impersonationAdminAdapter.js"
import { impersonationAdminDurationBounds } from "./impersonationAdminDurationBounds.js"
import { impersonationAdminFailureStatusSelect } from "./impersonationAdminFailureStatusSelect.js"
import type { ImpersonationAdminStatus } from "./impersonationAdminStatusSchema.js"
import { impersonationAdminUserLabel } from "./impersonationAdminUserLabel.js"

type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

/** Only a 401 carrying a session code ends the session; every other refusal stays with the action that failed. */
const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

/**
 * Last-good content of the impersonation screen: the guard, the active session summary, and the lists it shows. The
 * start form's draft (reason, duration, selections) is never part of a snapshot.
 */
type ImpersonationAdminMemorySnapshot = {
  readonly active: ImpersonationAdminSession | null
  readonly eligibility: ImpersonationAdminEligibility
  readonly organizations: readonly ImpersonationAdminOrganizationOption[]
  readonly users: readonly User[]
}

type ImpersonationAdminPageStateOptions = {
  readonly adapter: ImpersonationAdminAdapter
  /** Audit-stream suffix below the shell base path; the demo shell keeps the events page. */
  readonly auditSuffix?: "/activity" | "/events"
  readonly confirm: (message: string) => boolean | Promise<boolean>
  /** Renders the ended confirmation without a prior mutation, so the state is URL-reachable. */
  readonly endedSeed?: () => boolean
  /** Injected so remaining-time display is deterministic in tests and demo fixtures. */
  readonly now: () => number
  /** Reactive key forcing a reload, such as the selected demo fixture state. */
  readonly reloadKey?: () => string
  /** The user the guarded start form is pre-bound to, when opened from a user detail page. */
  readonly targetUserId?: () => string | undefined
}

/**
 * Shared, adapter-agnostic state for the guarded impersonation controls and the persistent
 * banner. Views read only from here, so production and demo render identically.
 *
 * Nested impersonation is refused before any request is made and narrated to the operator,
 * and no session credential is ever held by this factory.
 */
export function impersonationAdminPageStateCreate(options: ImpersonationAdminPageStateOptions) {
  const adapter = options.adapter
  const status = createSignalObject<ImpersonationAdminStatus>("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const validationMessage = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const eligibility = createSignalObject<ImpersonationAdminEligibility | undefined>(undefined)
  const active = createSignalObject<ImpersonationAdminSession | null>(null)
  const users = createSignalObject<readonly User[]>([])
  const organizations = createSignalObject<readonly ImpersonationAdminOrganizationOption[]>([])
  const targetUserId = createSignalObject("")
  const organizationId = createSignalObject("")
  const reason = createSignalObject("")
  const durationSeconds = createSignalObject(600)
  /** Inline notice for a refused start or end: shown beside the action, never as a page-wide state. */
  const actionError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)

  /** Load failures and session expiry only: this replaces the page state. */
  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    if (sessionExpiredGet(result)) return status.set("expired")
    status.set(impersonationAdminFailureStatusSelect(result))
  }

  const pageReload = productionPageReloadStateCreate()
  // Preselects the user the page was opened for, otherwise the first listed user, unless a draft already has one.
  const targetDefaultSelect = (listedUsers: readonly User[]) => {
    const preselected = options.targetUserId?.()
    if (preselected !== undefined && preselected.length > 0) targetUserId.set(preselected)
    else if (targetUserId.get().length === 0) targetUserId.set(listedUsers[0]?.id ?? "")
  }

  // A refetch of the same subject keeps the last-good content visible (dimmed); a revisit restores the stored
  // content at once and refetches behind it; another subject shows loading.
  const load = async () => {
    const identity = options.targetUserId?.() ?? ""
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<ImpersonationAdminMemorySnapshot>(identity, "")
      if (snapshot !== undefined) {
        eligibility.set(snapshot.eligibility)
        active.set(snapshot.active)
        users.set([...snapshot.users])
        organizations.set([...snapshot.organizations])
        targetDefaultSelect(snapshot.users)
        pageReload.show(identity)
        status.set("ready")
      }
    }
    const attempt = pageReload.start(identity, status.get() === "ready" || pageReload.shows(identity))
    if (!attempt.keepContent) status.set("loading")
    error.set(undefined)
    actionError.set(undefined)
    notice.set(undefined)
    try {
      await loadContent(attempt)
    } finally {
      attempt.finish(status.get() === "ready")
      // Only a fully permitted load is stored; a guard outcome is always re-decided by a fresh load.
      const eligibilityNow = eligibility.get()
      if (attempt.isCurrent() && status.get() === "ready" && eligibilityNow !== undefined)
        productionPageMemory.set(identity, "", {
          active: active.get(),
          eligibility: eligibilityNow,
          organizations: organizations.get(),
          users: users.get(),
        } satisfies ImpersonationAdminMemorySnapshot)
    }
  }

  const loadContent = async (attempt: { readonly isCurrent: () => boolean }) => {
    const current = await adapter.eligibilityGet()
    if (!attempt.isCurrent()) return
    if (!current.success) return fail(current)
    eligibility.set(current.data)
    // Guards resolve from eligibility alone: a denied or un-stepped-up actor never
    // reaches the candidate/organization lists, which they are not allowed to read.
    if (current.data.nested) {
      // A nested attempt only happens inside an impersonation, so the active session
      // still loads and its banner stays visible in this guarded state.
      const nestedSession = await adapter.activeGet()
      if (!attempt.isCurrent()) return
      if (!nestedSession.success) return fail(nestedSession)
      active.set(nestedSession.data)
      return status.set("nested-rejected")
    }
    if (!current.data.permitted) {
      if (current.data.assurance !== "multi_factor") return status.set("assurance-required")
      return status.set("permission-denied")
    }
    const [listed, organizationsListed, activeSession] = await Promise.all([
      adapter.userList(),
      adapter.organizationList(),
      adapter.activeGet(),
    ])
    if (!attempt.isCurrent()) return
    if (!listed.success) return fail(listed)
    if (!organizationsListed.success) return fail(organizationsListed)
    if (!activeSession.success) return fail(activeSession)
    users.set(listed.data)
    organizations.set(organizationsListed.data)
    active.set(activeSession.data)
    targetDefaultSelect(listed.data)
    if (options.endedSeed?.() === true) notice.set(messageTranslate("admin.impersonation.endedNotice"))
    status.set("ready")
  }

  /** A refused action: an inline notice beside it; a lost session or a step-up request uses the page state. */
  const refusalShow = (result: ResultErr) => {
    if (sessionExpiredGet(result) || productionStepUpRefusalIs(result)) return fail(result)
    actionError.set(productionErrorDetailGet(result))
  }

  const mutate = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<T | undefined> => {
    pendingId.set(id)
    actionError.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      refusalShow(result)
      return undefined
    }
    return result.data
  }

  createEffect(
    () => `${options.targetUserId?.() ?? ""}:${options.reloadKey?.() ?? ""}`,
    () => void load(),
  )

  return {
    actionErrorGet: actionError.get,
    active: active.get,
    durationSeconds,
    eligibility: eligibility.get,
    error: error.get,
    /** Deep link into the audit stream filtered to this impersonation session. */
    eventsHref: (basePath: string) => {
      const session = active.get()
      const suffix = options.auditSuffix ?? "/activity"
      if (session === null) return `${basePath}${suffix}?aggregateType=impersonation`
      return `${basePath}${suffix}?aggregateId=${encodeURIComponent(session.sessionId)}`
    },
    impersonationEnd: async () => {
      const session = active.get()
      if (session === null) return
      const confirmed = await options.confirm(
        messageTranslate("admin.impersonation.endConfirm", { subject: session.subjectLabel }),
      )
      if (confirmed !== true) return
      const data = await mutate(`impersonation:end:${session.sessionId}`, () =>
        adapter.impersonationEnd(session.sessionId),
      )
      if (data === undefined) return
      active.set(null)
      status.set("ready")
      notice.set(messageTranslate("admin.impersonation.endedNotice"))
    },
    impersonationStart: async () => {
      validationMessage.set(undefined)
      const current = eligibility.get()
      if (current?.nested) {
        // Refused locally as well, so a nested attempt never reaches the server.
        validationMessage.set(messageTranslate("admin.impersonation.nestedRejected"))
        return
      }
      const subjectId = targetUserId.get()
      const trimmedReason = reason.get().trim()
      const subject = users.get().find((user) => user.id === subjectId)
      if (subject === undefined) {
        validationMessage.set(messageTranslate("admin.impersonation.targetRequired"))
        return
      }
      if (current !== undefined && subject.id === current.actorId) {
        validationMessage.set(messageTranslate("admin.impersonation.selfRejected"))
        return
      }
      if (trimmedReason.length < 3 || trimmedReason.length > 256) {
        validationMessage.set(messageTranslate("admin.impersonation.reasonRequired"))
        return
      }
      const duration = durationSeconds.get()
      if (
        !Number.isSafeInteger(duration) ||
        duration < impersonationAdminDurationBounds.minimumSeconds ||
        duration > impersonationAdminDurationBounds.maximumSeconds
      ) {
        validationMessage.set(messageTranslate("admin.impersonation.durationInvalid"))
        return
      }
      const organization = organizationId.get()
      const confirmed = await options.confirm(
        messageTranslate("admin.impersonation.startConfirm", {
          subject: impersonationAdminUserLabel(subject),
        }),
      )
      if (confirmed !== true) return
      const data = await mutate("impersonation:start", () =>
        adapter.impersonationStart({
          durationSeconds: duration,
          ...(organization.length === 0 ? {} : { organizationId: organization }),
          reason: trimmedReason,
          targetUserId: subject.id,
        }),
      )
      if (data === undefined) return
      active.set(data)
      reason.set("")
      status.set("ready")
      notice.set(messageTranslate("admin.impersonation.startedNotice", { subject: data.subjectLabel }))
    },
    notice: notice.get,
    now: options.now,
    organizationId,
    organizations: organizations.get,
    pendingId: pendingId.get,
    reason,
    reload: () => void load(),
    /** Whole seconds left on the active impersonation, never negative. */
    remainingSeconds: () => {
      const session = active.get()
      if (session === null) return 0
      return Math.max(0, Math.floor((session.expiresAt - options.now()) / 1_000))
    },
    reloading: pageReload.reloading,
    status: status.get,
    targetUserId,
    userLabel: impersonationAdminUserLabel,
    users: users.get,
    validationMessage: validationMessage.get,
  }
}

export type ImpersonationAdminPageState = ReturnType<typeof impersonationAdminPageStateCreate>
