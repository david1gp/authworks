import { createEffect, untrack } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import type { ConfirmRequest } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { RealmAdministrator } from "../../realms/public/realmAdministratorSchema.js"
import type { DirectoryEntry } from "../public/directoryEntrySchema.js"
import type {
  DirectoryRealmAdministratorCandidate,
  DirectoryRealmAdministratorsAdapter,
} from "./directoryRealmAdministratorsAdapter.js"
import { directorySessionExpiredGet } from "./directorySessionExpiredGet.js"

export type DirectoryRealmAdministratorsStatus =
  "loading" | "ready" | "empty" | "error" | "permission-denied" | "expired"

type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

const pageSize = 20

export function directoryRealmAdministratorsPageStateCreate(options: {
  readonly adapter: DirectoryRealmAdministratorsAdapter
  readonly confirm: (request: ConfirmRequest) => boolean | Promise<boolean>
  readonly realmId: string
  readonly reloadKey?: () => string
  readonly search: () => string
}) {
  const adapter = options.adapter
  const status = createSignalObject<DirectoryRealmAdministratorsStatus>("loading")
  const searchStatus = createSignalObject<"idle" | "loading" | "ready" | "empty" | "error">("idle")
  const error = createSignalObject<string | undefined>(undefined)
  const searchError = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const danger = createSignalObject<string | undefined>(undefined)
  const actionRefusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const formRefusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const pageReload = productionPageReloadStateCreate()
  const administrators = createSignalObject<readonly RealmAdministrator[]>([])
  const candidates = createSignalObject<readonly DirectoryRealmAdministratorCandidate[]>([])

  const memoryIdentity = () => `realmAdministrators:${options.realmId}`
  const memoryWrite = (entries: readonly RealmAdministrator[]) =>
    productionPageMemory.set(memoryIdentity(), "", [...entries])

  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    if (directorySessionExpiredGet(result)) return status.set("expired")
    if (result.statusCode === 401 || result.statusCode === 403) return status.set("permission-denied")
    status.set("error")
  }
  const confirmed = async (request: ConfirmRequest) => (await options.confirm(request)) === true

  const load = async () => {
    if (!pageReload.shows(memoryIdentity())) {
      const snapshot = productionPageMemory.get<RealmAdministrator[]>(memoryIdentity(), "")
      if (snapshot !== undefined) {
        administrators.set(snapshot)
        pageReload.show(memoryIdentity())
        status.set("ready")
      }
    }
    const attempt = pageReload.start(memoryIdentity(), status.get() === "ready" || pageReload.shows(memoryIdentity()))
    if (!attempt.keepContent) status.set("loading")
    error.set(undefined)
    danger.set(undefined)
    notice.set(undefined)
    try {
      await loadContent(attempt)
    } finally {
      attempt.finish(status.get() === "ready")
    }
  }

  const loadContent = async (attempt: { readonly isCurrent: () => boolean }) => {
    if (options.realmId.length === 0) {
      error.set(messageTranslate("admin.common.permission"))
      return status.set("permission-denied")
    }
    const listed = await adapter.administratorList()
    if (!attempt.isCurrent()) return
    if (!listed.success) return fail(listed)
    administrators.set([...listed.data])
    memoryWrite(listed.data)
    status.set(listed.data.length === 0 ? "empty" : "ready")
  }

  const candidateBuild = (entry: DirectoryEntry): DirectoryRealmAdministratorCandidate => ({
    alreadyAdmin: administrators.get().some((admin) => admin.userId === entry.user.id),
    displayName: entry.user.displayName ?? entry.user.userName,
    email: entry.user.email,
    userId: entry.user.id,
    userName: entry.user.userName,
  })

  const candidateSearch = async (search: string) => {
    const trimmed = search.trim()
    if (trimmed.length === 0) {
      candidates.set([])
      searchStatus.set("idle")
      return
    }
    searchStatus.set("loading")
    searchError.set(undefined)
    const found = await adapter.realmUserSearch(trimmed)
    if (!found.success) {
      searchError.set(found.errorMessage)
      searchStatus.set("error")
      return
    }
    const limited = found.data.slice(0, pageSize).map(candidateBuild)
    candidates.set(limited)
    searchStatus.set(limited.length === 0 ? "empty" : "ready")
  }

  const refusalShow = (failure: ResultErr, channel: "action" | "form") => {
    if (failure.code === "realms.administrator-last") {
      danger.set(messageTranslate("admin.realmAdministrators.lastAdminHint"))
      return
    }
    if (directorySessionExpiredGet(failure)) return fail(failure)
    const detail = productionErrorDetailGet(failure)
    if (channel === "form") formRefusal.set(detail)
    else actionRefusal.set(detail)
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

  const administratorRemove = async (administrator: RealmAdministrator) => {
    danger.set(undefined)
    notice.set(undefined)
    if (
      !(await confirmed({
        acceptLabel: messageTranslate("admin.realmAdministrators.confirmRemoveAccept"),
        message: messageTranslate("admin.realmAdministrators.confirmRemoveMessage", {
          name: administrator.user.displayName ?? administrator.user.userName,
        }),
        title: messageTranslate("admin.realmAdministrators.confirmRemoveTitle"),
      }))
    )
      return
    const removed = await mutate(
      `revoke:${administrator.userId}`,
      () => adapter.administratorRevoke(administrator.userId),
      "action",
    )
    if (removed === undefined) return
    administrators.set(administrators.get().filter((entry) => entry.userId !== removed.userId))
    notice.set(
      messageTranslate("admin.realmAdministrators.removed", {
        name: administrator.user.displayName ?? administrator.user.userName,
      }),
    )
  }

  const administratorGrant = async (candidate: DirectoryRealmAdministratorCandidate) => {
    danger.set(undefined)
    notice.set(undefined)
    if (candidate.alreadyAdmin) return false
    const created = await mutate(
      `grant:${candidate.userId}`,
      () => adapter.administratorGrant(candidate.userId),
      "form",
    )
    if (created === undefined) return false
    const next = [...administrators.get(), created.administrator].sort((left, right) =>
      (left.user.displayName ?? left.user.userName).localeCompare(right.user.displayName ?? right.user.userName),
    )
    administrators.set(next)
    memoryWrite(next)
    status.set("ready")
    notice.set(messageTranslate("admin.realmAdministrators.added", { name: candidate.displayName }))
    candidates.set(
      candidates.get().map((entry) => (entry.userId === candidate.userId ? { ...entry, alreadyAdmin: true } : entry)),
    )
    return true
  }

  createEffect(
    () => `${options.realmId}:${options.reloadKey?.() ?? ""}`,
    () => {
      void untrack(load)
    },
  )

  return {
    administrators: administrators.get,
    administratorGrant,
    administratorRemove,
    candidates: candidates.get,
    candidateSearch,
    actionRefusal: actionRefusal.get,
    danger: danger.get,
    error: error.get,
    formRefusal: formRefusal.get,
    lastAdmin: () => administrators.get().length === 1,
    notice: notice.get,
    pendingId: pendingId.get,
    reload: () => void load(),
    reloading: pageReload.reloading,
    searchError: searchError.get,
    searchStatus: searchStatus.get,
    status: status.get,
  }
}

export type DirectoryRealmAdministratorsPageState = ReturnType<typeof directoryRealmAdministratorsPageStateCreate>
