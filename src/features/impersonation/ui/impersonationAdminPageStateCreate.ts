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

const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

type ImpersonationAdminMemorySnapshot = {
  readonly active: ImpersonationAdminSession | null
  readonly eligibility: ImpersonationAdminEligibility
  readonly organizations: readonly ImpersonationAdminOrganizationOption[]
  readonly users: readonly User[]
}

type ImpersonationAdminPageStateOptions = {
  readonly adapter: ImpersonationAdminAdapter
  readonly auditSuffix?: "/activity" | "/events"
  readonly confirm: (message: string) => boolean | Promise<boolean>
  readonly endedSeed?: () => boolean
  readonly now: () => number
  readonly reloadKey?: () => string
  readonly targetUserId?: () => string | undefined
}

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
  const actionError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)

  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    if (sessionExpiredGet(result)) return status.set("expired")
    status.set(impersonationAdminFailureStatusSelect(result))
  }

  const pageReload = productionPageReloadStateCreate()
  const targetDefaultSelect = (listedUsers: readonly User[]) => {
    const preselected = options.targetUserId?.()
    if (preselected !== undefined && preselected.length > 0) targetUserId.set(preselected)
    else if (targetUserId.get().length === 0) targetUserId.set(listedUsers[0]?.id ?? "")
  }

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
    if (current.data.nested) {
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
