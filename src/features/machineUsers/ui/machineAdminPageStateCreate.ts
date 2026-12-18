import { createEffect, untrack } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"

import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import { productionStepUpRefusalIs } from "../../../ui/production/productionStepUpRefusalIs.js"
import type { MachineCredential } from "../public/machineCredentialSchema.js"
import type { MachineUserCreateRequest } from "../public/machineUserCreateRequestSchema.js"
import type { MachineUser } from "../public/machineUserSchema.js"
import type { MachineUserStatus } from "../public/machineUserStatusSchema.js"
import type { MachineUserUpdateRequest } from "../public/machineUserUpdateRequestSchema.js"
import type { MachineAdminAdapter } from "./machineAdminAdapter.js"
import { machineAdminFailureStatusSelect } from "./machineAdminFailureStatusSelect.js"
import type { MachineAdminIssuedSecret } from "./machineAdminIssuedSecret.js"
import type { MachineAdminScreen } from "./machineAdminScreenSchema.js"
import type { MachineAdminStatus } from "./machineAdminStatusSchema.js"

type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

/** Only a 401 carrying a session code ends the session; every other refusal stays with the action that failed. */
const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

/**
 * Last-good list and detail data of one machine-user screen. Secrets shown once (a created API key, a personal access
 * token, a rotated client secret) live only in the issued-secret state, which is never part of a snapshot.
 */
type MachineAdminMemorySnapshot = {
  readonly credentials?: readonly MachineCredential[]
  readonly machineUser?: MachineUser
  readonly machineUsers?: readonly MachineUser[]
  readonly nextPageToken?: string
  readonly status: "empty" | "ready"
}

type MachineCredentialIssueInput = {
  readonly expiresAt?: number
  readonly name: string
  readonly scopes?: string[]
}

type MachineAdminPageStateCreateOptions = {
  readonly adapter: MachineAdminAdapter
  readonly confirm: (message: string) => boolean | Promise<boolean>
  readonly machineUserId: () => string | undefined
  /**
   * Renders an already-issued one-time secret without a mutation. Only the demo adapter
   * supplies this, so the one-time state is reachable directly from a URL.
   */
  readonly issuedSecretSeed?: () => MachineAdminIssuedSecret | undefined
  /** Records that a seeded one-time secret was acknowledged, so a reload does not show it again. */
  readonly onIssuedSecretAcknowledge?: (issued: MachineAdminIssuedSecret) => void
  /** Injected so credential expiry is deterministic in tests and demo fixtures. */
  readonly now: () => number
  readonly reloadKey?: () => string
  readonly screen: () => MachineAdminScreen
}

/**
 * Shared, adapter-agnostic state for every machine-user administration screen. Views read
 * only from here, so production and demo render identically. Issued secrets never leave this
 * factory's memory: they are not persisted, logged, or re-fetchable.
 */
export function machineAdminPageStateCreate(options: MachineAdminPageStateCreateOptions) {
  const adapter = options.adapter
  const status = createSignalObject<MachineAdminStatus>("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const machineUsers = createSignalObject<readonly MachineUser[]>([])
  const machineUser = createSignalObject<MachineUser | undefined>(undefined)
  const credentials = createSignalObject<readonly MachineCredential[]>([])
  const issuedSecret = createSignalObject<MachineAdminIssuedSecret | undefined>(undefined)
  const secretAcknowledged = createSignalObject(false)
  const nextPageToken = createSignalObject<string | undefined>(undefined)
  const pageTokens = createSignalObject<readonly string[]>([])
  /** Inline notice for a refused action on the page (menu items, confirmations, inline forms). */
  const actionError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  /** Refused submit of an open dialog: shown inside the dialog, which stays open for a retry. */
  const dialogError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)

  /** Load failures and session expiry only: this replaces the page state. */
  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    if (sessionExpiredGet(result)) return status.set("expired")
    status.set(machineAdminFailureStatusSelect(result))
  }
  const pageToken = () => pageTokens.get().at(-1)
  const issuedSecretSeed = () => options.issuedSecretSeed?.()
  /** Every destructive action awaits an explicit confirmation that the operator can cancel. */
  const confirmed = async (key: Parameters<typeof messageTranslate>[0]) =>
    (await options.confirm(messageTranslate(key))) === true
  const machineUserName = (machineUserId: string) =>
    machineUsers.get().find((item) => item.id === machineUserId)?.displayName ??
    (machineUser.get()?.id === machineUserId ? machineUser.get()?.displayName : undefined) ??
    machineUserId

  const pageReload = productionPageReloadStateCreate()
  const identityGet = () => `${options.screen()}:${options.machineUserId() ?? ""}`
  const memorySnapshotCreate = (screen: MachineAdminScreen): MachineAdminMemorySnapshot | undefined => {
    const current = status.get()
    if (current !== "ready" && current !== "empty") return undefined
    if (screen === "machine-users")
      return { machineUsers: machineUsers.get(), nextPageToken: nextPageToken.get(), status: current }
    return {
      credentials: credentials.get(),
      machineUser: machineUser.get(),
      machineUsers: machineUsers.get(),
      nextPageToken: nextPageToken.get(),
      status: current,
    }
  }

  const memoryApply = (screen: MachineAdminScreen, snapshot: MachineAdminMemorySnapshot) => {
    machineUsers.set([...(snapshot.machineUsers ?? [])])
    nextPageToken.set(snapshot.nextPageToken)
    if (screen !== "machine-users") {
      credentials.set([...(snapshot.credentials ?? [])])
      if (snapshot.machineUser !== undefined) machineUser.set(snapshot.machineUser)
    }
    status.set(snapshot.status)
  }

  // A refetch of the same subject keeps the last-good content visible (dimmed); a revisit restores the stored
  // content at once and refetches behind it; another subject shows loading.
  const load = async () => {
    const screen = options.screen()
    const identity = identityGet()
    const query = JSON.stringify({ page: pageToken() ?? "" })
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<MachineAdminMemorySnapshot>(identity, query)
      if (snapshot !== undefined) {
        memoryApply(screen, snapshot)
        pageReload.show(identity)
      }
    }
    const attempt = pageReload.start(
      identity,
      status.get() === "ready" || status.get() === "empty" || pageReload.shows(identity),
    )
    if (!attempt.keepContent) status.set("loading")
    error.set(undefined)
    actionError.set(undefined)
    notice.set(undefined)
    try {
      await loadContent(attempt)
    } finally {
      attempt.finish(status.get() === "ready" || status.get() === "empty")
      const snapshot = attempt.isCurrent() ? memorySnapshotCreate(screen) : undefined
      if (snapshot !== undefined) productionPageMemory.set(identity, query, snapshot)
    }
  }

  const loadContent = async (attempt: { readonly isCurrent: () => boolean }) => {
    const screen = options.screen()

    if (screen === "machine-users") {
      const listed = await adapter.machineUserList(pageToken())
      if (!attempt.isCurrent()) return
      if (!listed.success) return fail(listed)
      machineUsers.set(listed.data.items)
      nextPageToken.set(listed.data.nextPageToken)
      return status.set(listed.data.items.length === 0 ? "empty" : "ready")
    }

    const currentMachineUserId = options.machineUserId()

    if (screen === "machine-user-detail") {
      if (currentMachineUserId === undefined) {
        error.set(messageTranslate("admin.machine.users.missingId"))
        return status.set("error")
      }
      const current = await adapter.machineUserGet(currentMachineUserId)
      if (!attempt.isCurrent()) return
      if (!current.success) return fail(current)
      machineUser.set(current.data)
      const listed = await adapter.credentialList(currentMachineUserId, pageToken())
      if (!attempt.isCurrent()) return
      if (!listed.success) return fail(listed)
      credentials.set(listed.data.items)
      nextPageToken.set(listed.data.nextPageToken)
      return status.set("ready")
    }

    // The credential overview resolves its subject from the directory when none is selected.
    const directory = await adapter.machineUserList()
    if (!attempt.isCurrent()) return
    if (!directory.success) return fail(directory)
    machineUsers.set(directory.data.items)
    const selectedId = currentMachineUserId ?? directory.data.items[0]?.id
    if (selectedId === undefined) {
      credentials.set([])
      return status.set("empty")
    }
    const [current, listed] = await Promise.all([
      adapter.machineUserGet(selectedId),
      adapter.credentialList(selectedId, pageToken()),
    ])
    if (!attempt.isCurrent()) return
    if (!current.success) return fail(current)
    if (!listed.success) return fail(listed)
    machineUser.set(current.data)
    credentials.set(listed.data.items)
    nextPageToken.set(listed.data.nextPageToken)
    status.set(listed.data.items.length === 0 ? "empty" : "ready")
  }

  /** A refused action with no dialog open: an inline notice; a lost session or a step-up request uses the page state. */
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

  /** `mutate` for the submit of an open dialog: the refusal is shown in the dialog and the dialog stays open. */
  const dialogMutate = async <T>(id: string, operation: () => Promise<Result<T>>): Promise<T | undefined> => {
    pendingId.set(id)
    dialogError.set(undefined)
    const result = await operation()
    pendingId.set(undefined)
    if (!result.success) {
      if (sessionExpiredGet(result) || productionStepUpRefusalIs(result)) fail(result)
      else dialogError.set(productionErrorDetailGet(result))
      return undefined
    }
    return result.data
  }
  const credentialIssueApply = (credential: MachineCredential, secret: string, noticeKey: string) => {
    credentials.set([credential, ...credentials.get()])
    status.set("ready")
    notice.set(noticeKey)
    secretAcknowledged.set(false)
    issuedSecret.set({
      kind: credential.kind,
      machineUserId: credential.machineUserId,
      machineUserName: machineUserName(credential.machineUserId),
      name: credential.name ?? credential.id,
      secret,
    })
  }

  // URL-only changes that leave the subject, screen, page, and fixture identical — closing the
  // issue dialog, typing in the search box — re-run this effect even though nothing was reloaded.
  // Comparing the key explicitly keeps those from discarding a secret that was just issued and
  // has not been acknowledged yet, which previously closed the flow with no usable value.
  const reloadKey = () =>
    `${options.screen()}:${options.machineUserId() ?? ""}:${pageTokens.get().length}:${options.reloadKey?.() ?? ""}`
  let loadedKey: string | undefined
  // A page cursor belongs to its screen and subject: switching either restarts from the
  // first page, otherwise the new list starts mid-page and can come back empty.
  const subjectSignature = () => `${options.screen()}:${options.machineUserId() ?? ""}`
  const appliedSubjectSignature = createSignalObject<string | undefined>(undefined)
  createEffect(reloadKey, () =>
    untrack(() => {
      const key = reloadKey()
      if (key === loadedKey) return
      loadedKey = key
      const subject = subjectSignature()
      if (appliedSubjectSignature.get() !== subject) {
        appliedSubjectSignature.set(subject)
        if (pageTokens.get().length > 0) {
          pageTokens.set([])
          return
        }
      }
      secretAcknowledged.set(false)
      issuedSecret.set(undefined)
      void untrack(load)
    }),
  )

  return {
    actionErrorGet: actionError.get,
    dialogErrorClear: () => dialogError.set(undefined),
    dialogErrorGet: dialogError.get,
    apiKeyCreate: async (machineUserId: string, input: MachineCredentialIssueInput) => {
      const issued = await dialogMutate("credential:api-key", () =>
        adapter.apiKeyCreate(machineUserId, { ...input, machineUserId }),
      )
      if (issued === undefined) return false
      credentialIssueApply(issued.credential, issued.secret, "api-key-created")
      return true
    },
    clientSecretRotate: async (machineUserId: string) => {
      if (!(await confirmed("admin.machine.secret.rotateConfirm"))) return
      const rotated = await mutate(`client-secret:${machineUserId}`, () => adapter.clientSecretRotate(machineUserId))
      if (rotated === undefined) return
      machineUser.set(rotated.machineUser)
      machineUsers.set(machineUsers.get().map((item) => (item.id === machineUserId ? rotated.machineUser : item)))
      notice.set("client-secret-rotated")
      secretAcknowledged.set(false)
      issuedSecret.set({
        clientId: rotated.clientId,
        kind: "client_secret",
        machineUserId: rotated.machineUser.id,
        machineUserName: rotated.machineUser.displayName,
        name: rotated.machineUser.displayName,
        secret: rotated.clientSecret,
      })
    },
    credentialRevoke: async (credentialId: string) => {
      if (!(await confirmed("admin.machine.credentials.revokeConfirm"))) return
      const revoked = await mutate(`credential:${credentialId}`, () => adapter.credentialRevoke(credentialId))
      if (revoked === undefined) return
      credentials.set(credentials.get().map((item) => (item.id === credentialId ? revoked : item)))
      notice.set("credential-revoked")
    },
    credentialState: (credential: MachineCredential) => {
      if (credential.revokedAt !== undefined) return "revoked" as const
      if (credential.expiresAt !== undefined && credential.expiresAt <= options.now()) return "expired" as const
      return "active" as const
    },
    credentials: credentials.get,
    error: error.get,
    hasNextPage: () => nextPageToken.get() !== undefined,
    hasPreviousPage: () => pageTokens.get().length > 0,
    /** The one-time secret, hidden as soon as it has been acknowledged. */
    issuedSecret: () => {
      if (secretAcknowledged.get()) return undefined
      return issuedSecret.get() ?? issuedSecretSeed()
    },
    issuedSecretAcknowledge: () => {
      // An acknowledged seeded secret must stay hidden across reloads in this browser session.
      const seeded = issuedSecret.get() === undefined ? issuedSecretSeed() : undefined
      if (seeded !== undefined) options.onIssuedSecretAcknowledge?.(seeded)
      secretAcknowledged.set(true)
      issuedSecret.set(undefined)
    },
    machineUser: machineUser.get,
    machineUserCreate: async (input: MachineUserCreateRequest) => {
      const created = await dialogMutate("machine-user:create", () => adapter.machineUserCreate(input))
      if (created === undefined) return false
      machineUsers.set([...machineUsers.get(), created.machineUser])
      status.set("ready")
      notice.set("machine-user-created")
      secretAcknowledged.set(false)
      issuedSecret.set({
        clientId: created.clientId,
        kind: "client_secret",
        machineUserId: created.machineUser.id,
        machineUserName: created.machineUser.displayName,
        name: created.machineUser.displayName,
        secret: created.clientSecret,
      })
      return true
    },
    machineUserUpdate: async (machineUserId: string, input: MachineUserUpdateRequest): Promise<string | undefined> => {
      pendingId.set(`machine-user:${machineUserId}`)
      error.set(undefined)
      const result = await adapter.machineUserUpdate(machineUserId, input)
      pendingId.set(undefined)
      // A failed edit stays local to the edit dialog: unlike lifecycle failures, it must
      // not flip the detail screen into its error panel, so the message travels back to
      // the form instead of through the shared page error.
      if (!result.success) return result.errorMessage
      machineUser.set(result.data)
      machineUsers.set(machineUsers.get().map((item) => (item.id === machineUserId ? result.data : item)))
      notice.set("machine-user-updated")
      return undefined
    },
    machineUserLifecycleSet: async (machineUserId: string, nextStatus: MachineUserStatus) => {
      if (nextStatus === "removed" && !(await confirmed("admin.machine.lifecycle.removeConfirm"))) return
      const updated = await mutate(`machine-user:${machineUserId}`, () =>
        adapter.machineUserLifecycleSet(machineUserId, { status: nextStatus }),
      )
      if (updated === undefined) return
      machineUser.set(updated)
      machineUsers.set(machineUsers.get().map((item) => (item.id === machineUserId ? updated : item)))
      notice.set("machine-user-lifecycle")
    },
    machineUserName,
    machineUsers: machineUsers.get,
    notice: notice.get,
    now: options.now,
    pageNext: () => {
      const token = nextPageToken.get()
      if (token === undefined) return
      pageTokens.set([...pageTokens.get(), token])
    },
    pagePrevious: () => pageTokens.set(pageTokens.get().slice(0, -1)),
    pendingId: pendingId.get,
    personalAccessTokenCreate: async (machineUserId: string, input: MachineCredentialIssueInput) => {
      const issued = await dialogMutate("credential:pat", () =>
        adapter.personalAccessTokenCreate(machineUserId, { ...input, machineUserId }),
      )
      if (issued === undefined) return false
      credentialIssueApply(issued.credential, issued.secret, "personal-access-token-created")
      return true
    },
    reload: () => void load(),
    reloading: pageReload.reloading,
    status: status.get,
  }
}

export type MachineAdminPageState = ReturnType<typeof machineAdminPageStateCreate>
