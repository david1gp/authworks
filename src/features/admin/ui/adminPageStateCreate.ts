import { createEffect, untrack } from "solid-js"
import * as v from "valibot"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { ListQuery } from "../../../platform/http/listQuerySchema.js"
import { authenticatedUrlSearchParamWrite } from "../../../ui/authenticated/authenticatedUrlSearchParamWrite.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { Event as TenantEvent } from "../../events/public/eventSchema.js"
import type { Realm } from "../../realms/public/realmSchema.js"
import type { RealmStatus } from "../../realms/public/realmStatusSchema.js"
import type { RealmSummaryResponse } from "../../realms/public/realmSummaryResponseSchema.js"
import type { Session } from "../../sessions/public/sessionSchema.js"
import {
  type WhatsappOtpUsageQuery,
  whatsappOtpUsageQuerySchema,
} from "../../whatsappOtp/public/whatsappOtpUsageQuerySchema.js"
import type { WhatsappOtpUsageResponse } from "../../whatsappOtp/public/whatsappOtpUsageResponseSchema.js"
import type { AdminAdapter, AdminSession } from "./adminAdapter.js"
import { adminEventExportDownload } from "./adminEventExportDownload.js"
import {
  type AdminEventFilterKey,
  type AdminEventFilters,
  adminEventFiltersParse,
  adminEventFiltersToQuery,
} from "./adminEventFiltersSchema.js"
import type { AdminScreen } from "./adminScreenSchema.js"
import type { AdminViewStatus } from "./adminViewStatusSchema.js"

type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

type AdminMemorySnapshot = {
  readonly events?: readonly TenantEvent[]
  readonly nextPageToken?: string
  readonly realm?: Realm
  readonly realmSummary?: RealmSummaryResponse
  readonly sessions?: readonly Session[]
  readonly status: "empty" | "ready"
  readonly whatsappUsage?: WhatsappOtpUsageResponse
}

type AdminPageStateOptions = {
  readonly adapter: AdminAdapter
  readonly confirm: (message: string) => boolean | Promise<boolean>
  readonly initialStatus?: AdminViewStatus
  readonly pageSize?: number
  readonly reloadKey?: () => string
  readonly screen: () => AdminScreen
  readonly eventFilterSearch?: () => string
  readonly sessionListSearch?: () => string
  readonly whatsappWindowSearch?: () => string
  readonly userId?: () => string | undefined
}

export function adminPageStateCreate(options: AdminPageStateOptions) {
  const pageSize = options.pageSize ?? 20
  const confirmAction = options.confirm
  const status = createSignalObject<AdminViewStatus>(options.initialStatus ?? "loading")
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const validationMessage = createSignalObject<string | undefined>(undefined)
  const actionRefusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const formRefusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const events = createSignalObject<readonly TenantEvent[]>([])
  const sessions = createSignalObject<readonly Session[]>([])
  const realm = createSignalObject<Realm | undefined>(undefined)
  const realmSummary = createSignalObject<RealmSummaryResponse | undefined>(undefined)
  const whatsappUsage = createSignalObject<WhatsappOtpUsageResponse | undefined>(undefined)
  const sessionSearch = (): string => options.sessionListSearch?.() ?? ""
  const sessionSearchInput = (value: string) => authenticatedUrlSearchParamWrite("q", value)
  const whatsappWindowSelected = createSignalObject<WhatsappOtpUsageQuery["window"] | undefined>(undefined)
  const whatsappWindow = (): WhatsappOtpUsageQuery["window"] => {
    const selected = whatsappWindowSelected.get()
    if (selected !== undefined) return selected
    const raw =
      options.whatsappWindowSearch === undefined
        ? undefined
        : new URLSearchParams(options.whatsappWindowSearch()).get("window")
    const parsed = v.safeParse(whatsappOtpUsageQuerySchema, raw === null || raw === undefined ? {} : { window: raw })
    return parsed.success ? parsed.output.window : "24h"
  }
  const whatsappWindowSet = (window: WhatsappOtpUsageQuery["window"]): void => {
    whatsappWindowSelected.set(window)
    authenticatedUrlSearchParamWrite("window", window)
  }
  const eventMoreFilters = createSignalObject(false)
  const eventFilters = (): AdminEventFilters => adminEventFiltersParse(options.eventFilterSearch?.() ?? "")
  const eventFiltersKey = () =>
    (["actorId", "aggregateId", "aggregateType", "eventType", "occurredFrom", "occurredTo", "userSubjectId"] as const)
      .map((key) => eventFilters()[key] ?? "")
      .join("|")
  const expandedEventId = createSignalObject<string | undefined>(undefined)
  const pageTokens = createSignalObject<readonly string[]>([])
  const nextPageToken = createSignalObject<string | undefined>(undefined)
  const realmName = createSignalObject("")
  const realmDomains = createSignalObject("")
  const realmStatus = createSignalObject<RealmStatus>("active")
  const session = createSignalObject<AdminSession | undefined>(undefined)
  const signInSecret = createSignalObject("")
  const lifecycleConfirmation = createSignalObject("")

  const pageReload = productionPageReloadStateCreate()
  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    if (result.code === "sessions.unauthorized") return status.set("expired")
    if (result.code === "realms.forbidden") return status.set("permission-denied")
    if (result.statusCode === 401) return status.set("expired")
    if (result.statusCode === 403) return status.set("permission-denied")
    status.set("error")
  }
  const refusalShow = (failure: ResultErr, channel: "action" | "form") => {
    if (sessionExpiredGet(failure)) return fail(failure)
    const detail = productionErrorDetailGet(failure)
    if (channel === "form") formRefusal.set(detail)
    else actionRefusal.set(detail)
  }
  const failWithKey = (key: "admin.common.permission") => {
    error.set(messageTranslate(key))
    status.set("error")
  }
  const realmApply = (next: Realm) => {
    realm.set(next)
    realmName.set(next.name)
    realmDomains.set(next.domains.join(", "))
    realmStatus.set(next.status)
  }
  const query = (): ListQuery => {
    const token = pageTokens.get().at(-1)
    return token === undefined ? { pageSize } : { pageSize, pageToken: token }
  }

  const memoryQuery = () =>
    JSON.stringify({
      events: eventFiltersKey(),
      page: pageTokens.get().at(-1) ?? "",
      search: sessionSearch().trim(),
      window: whatsappWindow(),
    })

  const memorySnapshotCreate = (screen: AdminScreen): AdminMemorySnapshot | undefined => {
    const current = status.get()
    if (current !== "ready" && current !== "empty") return undefined
    if (screen === "sessions") return { nextPageToken: nextPageToken.get(), sessions: sessions.get(), status: current }
    if (screen === "audit-events") return { events: events.get(), nextPageToken: nextPageToken.get(), status: current }
    if (screen === "realm")
      return {
        events: events.get(),
        realm: realm.get(),
        realmSummary: realmSummary.get(),
        status: current,
        whatsappUsage: whatsappUsage.get(),
      }
    if (screen === "whatsapp") return { status: current, whatsappUsage: whatsappUsage.get() }
    return undefined
  }

  const memoryApply = (screen: AdminScreen, snapshot: AdminMemorySnapshot) => {
    if (screen === "sessions") {
      sessions.set([...(snapshot.sessions ?? [])])
      nextPageToken.set(snapshot.nextPageToken)
    } else if (screen === "audit-events") {
      events.set([...(snapshot.events ?? [])])
      nextPageToken.set(snapshot.nextPageToken)
    } else if (screen === "realm") {
      if (snapshot.realm !== undefined) realmApply(snapshot.realm)
      realmSummary.set(snapshot.realmSummary)
      events.set([...(snapshot.events ?? [])])
      whatsappUsage.set(snapshot.whatsappUsage)
    } else if (screen === "whatsapp") {
      whatsappUsage.set(snapshot.whatsappUsage)
    }
    status.set(snapshot.status)
  }

  const load = async () => {
    const screen = options.screen()
    const query = memoryQuery()
    if (screen !== "sign-in" && !pageReload.shows(screen)) {
      const snapshot = productionPageMemory.get<AdminMemorySnapshot>(screen, query)
      if (snapshot !== undefined) {
        memoryApply(screen, snapshot)
        pageReload.show(screen)
      }
    }
    const attempt = pageReload.start(
      screen,
      status.get() === "ready" || status.get() === "empty" || pageReload.shows(screen),
    )
    if (!attempt.keepContent) status.set("loading")
    error.set(undefined)
    notice.set(undefined)
    try {
      await loadContent(attempt)
    } finally {
      attempt.finish(status.get() === "ready" || status.get() === "empty")
      const snapshot = attempt.isCurrent() ? memorySnapshotCreate(screen) : undefined
      if (snapshot !== undefined) productionPageMemory.set(screen, query, snapshot)
    }
  }

  const loadContent = async (attempt: { readonly isCurrent: () => boolean }) => {
    if (options.screen() === "sign-in") {
      const current = await options.adapter.sessionCurrent()
      if (!attempt.isCurrent()) return
      if (!current.success) {
        if (current.code !== "sessions.unauthorized" && current.statusCode !== 401) error.set(current.errorMessage)
        return status.set("ready")
      }
      session.set(current.data)
      return status.set("signed-in")
    }
    if (options.screen() === "sessions") {
      const trimmedSearch = sessionSearch().trim()
      const result = await options.adapter.sessionList({
        ...query(),
        ...(trimmedSearch.length === 0 ? {} : { search: trimmedSearch }),
      })
      if (!attempt.isCurrent()) return
      if (!result.success) return fail(result)
      sessions.set(result.data.items)
      nextPageToken.set(result.data.nextPageToken)
      return status.set(result.data.items.length === 0 ? "empty" : "ready")
    }
    if (options.screen() === "realm") {
      const [current, result, summary, recent, usage] = await Promise.all([
        options.adapter.sessionCurrent(),
        options.adapter.realmGet(),
        options.adapter.realmSummaryGet(),
        options.adapter.eventList({ pageSize: 8 }),
        options.adapter.whatsappOtpUsageGet(),
      ])
      if (!attempt.isCurrent()) return
      if (!current.success) return fail(current)
      session.set(current.data)
      if (!result.success) return fail(result)
      realmApply(result.data.realm)
      realmSummary.set(summary.success ? summary.data : undefined)
      events.set(recent.success ? recent.data.items : [])
      whatsappUsage.set(usage.success ? usage.data : undefined)
      return status.set("ready")
    }
    if (options.screen() === "audit-events") {
      const result = await options.adapter.eventList({ ...query(), ...adminEventFiltersToQuery(eventFilters()) })
      if (!attempt.isCurrent()) return
      if (!result.success) return fail(result)
      events.set(result.data.items)
      nextPageToken.set(result.data.nextPageToken)
      return status.set(result.data.items.length === 0 ? "empty" : "ready")
    }
    if (options.screen() === "whatsapp") {
      const result = await options.adapter.whatsappOtpUsageGet({ window: whatsappWindow() })
      if (!attempt.isCurrent()) return
      if (!result.success) return fail(result)
      whatsappUsage.set(result.data)
      const empty = result.data.senders.length === 0 && result.data.recent.length === 0
      return status.set(empty ? "empty" : "ready")
    }
    return failWithKey("admin.common.permission")
  }

  const mutate = async <T>(
    id: string,
    operation: () => Promise<Result<T>>,
    channel: "action" | "form",
  ): Promise<T | undefined> => {
    pendingId.set(id)
    if (channel === "form") formRefusal.set(undefined)
    else actionRefusal.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      refusalShow(result, channel)
      return undefined
    }
    return result.data
  }

  const sessionListSignature = () => sessionSearch()
  const appliedSessionListSignature = createSignalObject("")
  createEffect(
    () =>
      `${options.screen()}:${options.userId?.() ?? ""}:${pageTokens.get().length}:${eventFiltersKey()}:${sessionListSignature()}:${whatsappWindow()}:${options.reloadKey?.() ?? ""}`,
    () =>
      untrack(() => {
        if (options.screen() === "sessions" && appliedSessionListSignature.get() !== sessionListSignature()) {
          appliedSessionListSignature.set(sessionListSignature())
          if (pageTokens.get().length > 0) {
            pageTokens.set([])
            return
          }
        }
        void untrack(load)
      }),
  )

  return {
    adminSignInSubmit: async (event: SubmitEvent) => {
      event.preventDefault()
      validationMessage.set(undefined)
      error.set(undefined)
      const credential = signInSecret.get().trim()
      if (credential.length < 32) {
        validationMessage.set(messageTranslate("admin.signIn.credentialInvalid"))
        return
      }
      status.set("loading")
      formRefusal.set(undefined)
      const result = await options.adapter.adminSignIn(credential)
      signInSecret.set("")
      if (!result.success) {
        formRefusal.set(productionErrorDetailGet(result))
        return status.set("ready")
      }
      session.set(result.data)
      status.set("signed-in")
    },
    adminSignOut: async () => {
      const confirmed = await confirmAction(messageTranslate("admin.signIn.signOutConfirm"))
      if (!confirmed) return
      const data = await mutate("session:sign-out", () => options.adapter.adminSignOut(), "action")
      if (data === undefined) return
      session.set(undefined)
      status.set("signed-out")
    },
    sessionRevoke: async (userId: string, sessionId: string) => {
      const confirmed = await confirmAction(messageTranslate("account.sessions.revokeConfirm"))
      if (!confirmed) return
      const data = await mutate(
        `session:${sessionId}`,
        () => options.adapter.sessionRevoke(userId, sessionId),
        "action",
      )
      if (data === undefined) return
      await load()
      notice.set(messageTranslate("admin.sessions.revoked"))
    },
    lifecycleConfirmation,
    realmLifecycleApply: async (next: RealmStatus) => {
      validationMessage.set(undefined)
      if (next === "disabled" && lifecycleConfirmation.get().trim() !== realm.get()?.name) {
        validationMessage.set(messageTranslate("admin.realm.confirmMismatch"))
        return
      }
      const data = await mutate(`realm:lifecycle:${next}`, () => options.adapter.realmUpdate({ status: next }), "form")
      if (data === undefined) return
      realmApply(data.realm)
      lifecycleConfirmation.set("")
      notice.set(
        next === "disabled" ? messageTranslate("admin.realm.disabled") : messageTranslate("admin.realm.enabled"),
      )
    },
    session: session.get,
    sessions: sessions.get,
    sessionSearch,
    sessionSearchInput,
    eventMoreFilters: eventMoreFilters.get,
    eventMoreFiltersToggle: () => eventMoreFilters.set(!eventMoreFilters.get()),
    realmSummary: realmSummary.get,
    whatsappUsage: whatsappUsage.get,
    whatsappWindow,
    whatsappWindowSet,
    actionRefusal: actionRefusal.get,
    formRefusal: formRefusal.get,
    signInSecret,
    error: error.get,
    events: events.get,
    eventFilters,
    eventFilterSet: (key: AdminEventFilterKey, value: string) => {
      pageTokens.set([])
      authenticatedUrlSearchParamWrite(key, value.trim())
    },
    eventFiltersClear: () => {
      pageTokens.set([])
      for (const key of [
        "actorId",
        "aggregateId",
        "aggregateType",
        "eventType",
        "occurredFrom",
        "occurredTo",
        "userSubjectId",
      ] as const)
        authenticatedUrlSearchParamWrite(key, "")
    },
    eventsExport: async () => {
      const exported = await mutate(
        "events:export",
        () => options.adapter.eventExport(adminEventFiltersToQuery(eventFilters())),
        "action",
      )
      if (exported === undefined) return
      adminEventExportDownload(exported.items)
      notice.set(messageTranslate("admin.events.exported", { count: exported.items.length }))
    },
    expandedEventId: expandedEventId.get,
    eventExpandToggle: (id: string) => expandedEventId.set(expandedEventId.get() === id ? undefined : id),
    hasNextPage: () => nextPageToken.get() !== undefined,
    hasPreviousPage: () => pageTokens.get().length > 0,
    notice: notice.get,
    pageNext: () => {
      const token = nextPageToken.get()
      if (token === undefined) return
      pageTokens.set([...pageTokens.get(), token])
    },
    pagePrevious: () => pageTokens.set(pageTokens.get().slice(0, -1)),
    pendingId: pendingId.get,
    realm: realm.get,
    realmDomains,
    realmName,
    realmSave: async (event: SubmitEvent) => {
      event.preventDefault()
      validationMessage.set(undefined)
      const name = realmName.get().trim()
      const domains = realmDomains
        .get()
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0)
      if (name.length === 0 || domains.length === 0) {
        validationMessage.set(messageTranslate("admin.realm.invalid"))
        return
      }
      if (realmStatus.get() === "disabled" && realm.get()?.status !== "disabled") {
        const confirmed = await confirmAction(messageTranslate("admin.realm.disableConfirm"))
        if (confirmed !== true) return
      }
      const data = await mutate(
        "realm",
        () => options.adapter.realmUpdate({ domain: domains[0], domains, name, status: realmStatus.get() }),
        "form",
      )
      if (data === undefined) return
      realmApply(data.realm)
      notice.set(messageTranslate("admin.realm.saved"))
    },
    realmStatus,
    reload: () => void load(),
    reloading: pageReload.reloading,
    status: status.get,
    validationMessage: validationMessage.get,
  }
}
