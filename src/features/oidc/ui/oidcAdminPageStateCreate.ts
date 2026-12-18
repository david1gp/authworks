import { createEffect, untrack } from "solid-js"
import type { Result, ResultErr } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"

import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import { productionStepUpRefusalIs } from "../../../ui/production/productionStepUpRefusalIs.js"
import type { OidcClientCreateRequest } from "../public/oidcClientCreateRequestSchema.js"
import type { OidcClient } from "../public/oidcClientSchema.js"
import type { OidcClientStatus } from "../public/oidcClientStatusSchema.js"
import type { OidcClientUpdateRequest } from "../public/oidcClientUpdateRequestSchema.js"
import type { OidcConsent } from "../public/oidcConsentSchema.js"
import type { OidcDiscovery } from "../public/oidcDiscoverySchema.js"
import type { OidcJwks } from "../public/oidcJwksSchema.js"
import type { OidcSigningKey } from "../public/oidcSigningKeySchema.js"
import type { OidcAdminAdapter } from "./oidcAdminAdapter.js"
import { oidcAdminFailureStatusSelect } from "./oidcAdminFailureStatusSelect.js"
import type { OidcAdminIssuedSecret } from "./oidcAdminIssuedSecret.js"
import type { OidcAdminScreen } from "./oidcAdminScreenSchema.js"
import type { OidcAdminStatus } from "./oidcAdminStatusSchema.js"

type DirectoryUser = { readonly id: string; readonly label: string }
type FailedResult = { readonly code?: string; readonly errorMessage: string; readonly statusCode?: number }

/** Only a 401 carrying a session code ends the session; every other refusal stays with the action that failed. */
const sessionExpiredGet = (failure: FailedResult): boolean =>
  failure.statusCode === 401 &&
  (failure.code === "sessions.unauthorized" || failure.code === "sessions.authentication-required")

/**
 * Last-good list and document data of one OIDC screen. The one-time client secret and any freshly generated
 * credential are never part of a snapshot: they live only in the issued-secret state, which is not stored.
 */
type OidcAdminMemorySnapshot = {
  readonly client?: OidcClient
  readonly clients?: readonly OidcClient[]
  readonly consents?: readonly OidcConsent[]
  readonly discovery?: OidcDiscovery
  readonly jwks?: OidcJwks
  readonly nextPageToken?: string
  readonly signingKeys?: readonly OidcSigningKey[]
  readonly status: "empty" | "ready"
  readonly userNextPageToken?: string
  readonly users?: readonly DirectoryUser[]
}

type OidcAdminPageStateCreateOptions = {
  readonly adapter: OidcAdminAdapter
  readonly confirm: (message: string) => boolean | Promise<boolean>
  readonly clientId: () => string | undefined
  readonly consentUserId: () => string | undefined
  readonly consentUserSearch?: () => string | undefined
  readonly consentUserSearchSet?: (value: string) => void
  /**
   * Renders an already-issued one-time secret without a mutation. Only the demo adapter
   * supplies this, so the one-time state is reachable directly from a URL.
   */
  readonly issuedSecretSeed?: () => OidcAdminIssuedSecret | undefined
  /**
   * Records that a seeded one-time secret was acknowledged so it does not reappear after a
   * reload. It receives only the client identity and kind, never the secret value.
   */
  readonly onIssuedSecretAcknowledge?: (issued: OidcAdminIssuedSecret) => void
  readonly screen: () => OidcAdminScreen
}

/**
 * Shared, adapter-agnostic state for every OIDC administration screen. Views read only
 * from here, so production and demo render identically. Issued secrets never leave this
 * factory's memory: they are not persisted, logged, or re-fetchable.
 */
export function oidcAdminPageStateCreate(options: OidcAdminPageStateCreateOptions) {
  const adapter = options.adapter
  const status = createSignalObject<OidcAdminStatus>("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const notice = createSignalObject<string | undefined>(undefined)
  const pendingId = createSignalObject<string | undefined>(undefined)
  const clients = createSignalObject<readonly OidcClient[]>([])
  const client = createSignalObject<OidcClient | undefined>(undefined)
  const signingKeys = createSignalObject<readonly OidcSigningKey[]>([])
  const consents = createSignalObject<readonly OidcConsent[]>([])
  const users = createSignalObject<readonly DirectoryUser[]>([])
  const discovery = createSignalObject<OidcDiscovery | undefined>(undefined)
  const jwks = createSignalObject<OidcJwks | undefined>(undefined)
  const issuedSecret = createSignalObject<OidcAdminIssuedSecret | undefined>(undefined)
  const secretAcknowledged = createSignalObject(false)
  const nextPageToken = createSignalObject<string | undefined>(undefined)
  const pageTokens = createSignalObject<readonly string[]>([])
  const userNextPageToken = createSignalObject<string | undefined>(undefined)
  const userPageTokens = createSignalObject<readonly string[]>([])
  /** Inline notice for a refused action on the page (menu items, confirmations, inline forms). */
  const actionError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  /** Refused submit of an open dialog: shown inside the dialog, which stays open for a retry. */
  const dialogError = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)

  /** Every destructive action awaits an explicit confirmation that the operator can cancel. */
  const confirmed = async (key: Parameters<typeof messageTranslate>[0]) =>
    (await options.confirm(messageTranslate(key))) === true

  /** Load failures and session expiry only: this replaces the page state. */
  const fail = (result: FailedResult) => {
    error.set(result.errorMessage)
    if (sessionExpiredGet(result)) return status.set("expired")
    status.set(oidcAdminFailureStatusSelect(result))
  }
  const pageToken = () => pageTokens.get().at(-1)
  const issuedSecretSeed = () => options.issuedSecretSeed?.()

  const pageReload = productionPageReloadStateCreate()
  const identityGet = () => `${options.screen()}:${options.clientId() ?? ""}:${options.consentUserId() ?? ""}`
  // The page query a snapshot is keyed by: the cursors and the directory search of the consent user list.
  const memoryQueryGet = () =>
    JSON.stringify({
      page: pageToken() ?? "",
      userPage: userPageTokens.get().at(-1) ?? "",
      userSearch: options.consentUserSearch?.()?.trim() ?? "",
    })

  const memorySnapshotCreate = (screen: OidcAdminScreen): OidcAdminMemorySnapshot | undefined => {
    const current = status.get()
    if (current !== "ready" && current !== "empty") return undefined
    if (screen === "oidc-clients")
      return { clients: clients.get(), nextPageToken: nextPageToken.get(), status: current }
    if (screen === "oidc-client-detail") return { client: client.get(), status: current }
    if (screen === "signing-keys")
      return { nextPageToken: nextPageToken.get(), signingKeys: signingKeys.get(), status: current }
    if (screen === "oidc-consents")
      return {
        clients: clients.get(),
        consents: consents.get(),
        nextPageToken: nextPageToken.get(),
        status: current,
        userNextPageToken: userNextPageToken.get(),
        users: users.get(),
      }
    return { discovery: discovery.get(), jwks: jwks.get(), status: current }
  }

  const memoryApply = (screen: OidcAdminScreen, snapshot: OidcAdminMemorySnapshot) => {
    if (screen === "oidc-clients") {
      clients.set([...(snapshot.clients ?? [])])
      nextPageToken.set(snapshot.nextPageToken)
    } else if (screen === "oidc-client-detail") {
      if (snapshot.client !== undefined) client.set(snapshot.client)
    } else if (screen === "signing-keys") {
      signingKeys.set([...(snapshot.signingKeys ?? [])])
      nextPageToken.set(snapshot.nextPageToken)
    } else if (screen === "oidc-consents") {
      users.set([...(snapshot.users ?? [])])
      userNextPageToken.set(snapshot.userNextPageToken)
      clients.set([...(snapshot.clients ?? [])])
      consents.set([...(snapshot.consents ?? [])])
      nextPageToken.set(snapshot.nextPageToken)
    } else {
      if (snapshot.discovery !== undefined) discovery.set(snapshot.discovery)
      if (snapshot.jwks !== undefined) jwks.set(snapshot.jwks)
    }
    status.set(snapshot.status)
  }

  // A refetch of the same subject keeps the last-good content visible (dimmed); a revisit restores the stored
  // content at once and refetches behind it; another subject shows loading.
  const load = async () => {
    const screen = options.screen()
    const identity = identityGet()
    const query = memoryQueryGet()
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<OidcAdminMemorySnapshot>(identity, query)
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

    if (screen === "oidc-clients") {
      const listed = await adapter.clientList(pageToken())
      if (!attempt.isCurrent()) return
      if (!listed.success) return fail(listed)
      clients.set(listed.data.items)
      nextPageToken.set(listed.data.nextPageToken)
      return status.set(listed.data.items.length === 0 ? "empty" : "ready")
    }

    if (screen === "oidc-client-detail") {
      const currentClientId = options.clientId()
      if (currentClientId === undefined) {
        error.set(messageTranslate("admin.oidc.clients.missingId"))
        return status.set("error")
      }
      const current = await adapter.clientGet(currentClientId)
      if (!attempt.isCurrent()) return
      if (!current.success) return fail(current)
      client.set(current.data)
      return status.set("ready")
    }

    if (screen === "signing-keys") {
      const listed = await adapter.signingKeyList(pageToken())
      if (!attempt.isCurrent()) return
      if (!listed.success) return fail(listed)
      signingKeys.set(listed.data.items)
      nextPageToken.set(listed.data.nextPageToken)
      return status.set(listed.data.items.length === 0 ? "empty" : "ready")
    }

    if (screen === "oidc-consents") {
      const userSearch = options.consentUserSearch?.()?.trim() ?? ""
      const userPageToken = userPageTokens.get().at(-1)
      const directory = await adapter.users({
        ...(userPageToken === undefined ? {} : { pageToken: userPageToken }),
        ...(userSearch.length === 0 ? {} : { search: userSearch }),
      })
      if (!attempt.isCurrent()) return
      if (!directory.success) return fail(directory)
      users.set(directory.data.items)
      userNextPageToken.set(directory.data.nextPageToken)
      const selectedUserId = options.consentUserId() ?? directory.data.items[0]?.id
      if (selectedUserId === undefined) {
        consents.set([])
        return status.set("empty")
      }
      const [listed, clientList] = await Promise.all([
        adapter.consentList(selectedUserId, pageToken()),
        adapter.clientList(),
      ])
      if (!attempt.isCurrent()) return
      if (!listed.success) return fail(listed)
      if (clientList.success) clients.set(clientList.data.items)
      consents.set(listed.data.items)
      nextPageToken.set(listed.data.nextPageToken)
      return status.set(listed.data.items.length === 0 ? "empty" : "ready")
    }

    const [discovered, keys] = await Promise.all([adapter.discoveryGet(), adapter.jwksGet()])
    if (!attempt.isCurrent()) return
    if (!discovered.success) return fail(discovered)
    if (!keys.success) return fail(keys)
    discovery.set(discovered.data)
    jwks.set(keys.data)
    status.set("ready")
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

  // A page cursor belongs to its screen and subject: switching either restarts from the
  // first page, otherwise the new list starts mid-page and can come back empty.
  const subjectSignature = () =>
    `${options.screen()}:${options.clientId() ?? ""}:${options.consentUserId() ?? ""}:${options.consentUserSearch?.() ?? ""}:${userPageTokens.get().length}`
  const appliedSubjectSignature = createSignalObject<string | undefined>(undefined)
  createEffect(
    () =>
      `${options.screen()}:${options.clientId() ?? ""}:${options.consentUserId() ?? ""}:${options.consentUserSearch?.() ?? ""}:${pageTokens.get().length}:${userPageTokens.get().length}`,
    () =>
      untrack(() => {
        const subject = subjectSignature()
        if (appliedSubjectSignature.get() !== subject) {
          appliedSubjectSignature.set(subject)
          if (pageTokens.get().length > 0) {
            pageTokens.set([])
            return
          }
        }
        void untrack(load)
      }),
  )

  return {
    actionErrorGet: actionError.get,
    client: client.get,
    clientCreate: async (input: OidcClientCreateRequest) => {
      const created = await dialogMutate("client:create", () => adapter.clientCreate(input))
      if (created === undefined) return false
      clients.set([...clients.get(), created.client])
      status.set("ready")
      notice.set("client-created")
      if (created.clientSecret !== undefined) {
        secretAcknowledged.set(false)
        issuedSecret.set({
          clientId: created.client.id,
          clientName: created.client.name,
          kind: "created",
          secret: created.clientSecret,
        })
      }
      return true
    },
    clientLifecycleSet: async (clientId: string, nextStatus: OidcClientStatus) => {
      if (nextStatus === "removed" && !(await confirmed("admin.oidc.clients.removeConfirm"))) return
      if (nextStatus === "inactive" && !(await confirmed("admin.oidc.clients.deactivateConfirm"))) return
      const updated = await mutate(`client:${clientId}`, () =>
        adapter.clientLifecycleSet(clientId, { status: nextStatus }),
      )
      if (updated === undefined) return
      client.set(updated)
      clients.set(clients.get().map((item) => (item.id === clientId ? updated : item)))
      notice.set("client-lifecycle")
    },
    clientName: (clientId: string) => clients.get().find((item) => item.id === clientId)?.name ?? clientId,
    clients: clients.get,
    clientSecretRevoke: async (clientId: string) => {
      if (!(await confirmed("admin.oidc.secret.revokeConfirm"))) return
      const updated = await mutate(`secret:${clientId}`, () => adapter.clientSecretRevoke(clientId))
      if (updated === undefined) return
      client.set(updated)
      clients.set(clients.get().map((item) => (item.id === clientId ? updated : item)))
      issuedSecret.set(undefined)
      notice.set("secret-revoked")
    },
    clientSecretRotate: async (clientId: string) => {
      if (!(await confirmed("admin.oidc.secret.rotateConfirm"))) return
      const rotated = await mutate(`secret:${clientId}`, () => adapter.clientSecretRotate(clientId))
      if (rotated === undefined) return
      client.set(rotated.client)
      clients.set(clients.get().map((item) => (item.id === clientId ? rotated.client : item)))
      notice.set("secret-rotated")
      if (rotated.clientSecret === undefined) return
      secretAcknowledged.set(false)
      issuedSecret.set({
        clientId: rotated.client.id,
        clientName: rotated.client.name,
        kind: "rotated",
        secret: rotated.clientSecret,
      })
    },
    clientUpdate: async (clientId: string, input: OidcClientUpdateRequest) => {
      const updated = await mutate(`client:${clientId}`, () => adapter.clientUpdate(clientId, input))
      if (updated === undefined) return false
      client.set(updated)
      clients.set(clients.get().map((item) => (item.id === clientId ? updated : item)))
      notice.set("client-saved")
      return true
    },
    consentRevoke: async (userId: string, clientId: string) => {
      if (!(await confirmed("admin.oidc.consents.revokeConfirm"))) return
      const revoked = await mutate(`consent:${clientId}`, () => adapter.consentRevoke(userId, clientId))
      if (revoked === undefined) return
      const remaining = consents.get().filter((item) => item.clientId !== clientId)
      consents.set(remaining)
      notice.set("consent-revoked")
      if (remaining.length === 0) status.set("empty")
    },
    consents: consents.get,
    dialogErrorClear: () => dialogError.set(undefined),
    dialogErrorGet: dialogError.get,
    discovery: discovery.get,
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
    jwks: jwks.get,
    notice: notice.get,
    pageNext: () => {
      const token = nextPageToken.get()
      if (token === undefined) return
      pageTokens.set([...pageTokens.get(), token])
    },
    pagePrevious: () => pageTokens.set(pageTokens.get().slice(0, -1)),
    pendingId: pendingId.get,
    reload: () => void load(),
    signingKeyCreate: async () => {
      const created = await mutate("signing-key:create", () => adapter.signingKeyCreate())
      if (created === undefined) return
      signingKeys.set([created, ...signingKeys.get()])
      status.set("ready")
      notice.set("signing-key-created")
    },
    signingKeyRetire: async (signingKeyId: string) => {
      if (!(await confirmed("admin.oidc.keys.retireConfirm"))) return
      const updated = await mutate(`signing-key:${signingKeyId}`, () => adapter.signingKeyRetire(signingKeyId))
      if (updated === undefined) return
      signingKeys.set(signingKeys.get().map((item) => (item.id === signingKeyId ? updated : item)))
      notice.set("signing-key-retired")
    },
    signingKeyRotate: async () => {
      if (!(await confirmed("admin.oidc.keys.rotateConfirm"))) return
      const created = await mutate("signing-key:rotate", () => adapter.signingKeyRotate())
      if (created === undefined) return
      const listed = await adapter.signingKeyList()
      if (listed.success) signingKeys.set(listed.data.items)
      else signingKeys.set([created, ...signingKeys.get()])
      status.set("ready")
      notice.set("signing-key-rotated")
    },
    signingKeys: signingKeys.get,
    reloading: pageReload.reloading,
    status: status.get,
    userHasNextPage: () => userNextPageToken.get() !== undefined,
    userHasPreviousPage: () => userPageTokens.get().length > 0,
    userLabel: (userId: string) => users.get().find((item) => item.id === userId)?.label ?? userId,
    userPageNext: () => {
      const token = userNextPageToken.get()
      if (token === undefined) return
      userPageTokens.set([...userPageTokens.get(), token])
    },
    userPagePrevious: () => userPageTokens.set(userPageTokens.get().slice(0, -1)),
    userSearch: () => options.consentUserSearch?.() ?? "",
    userSearchSet: (value: string) => {
      // A new search always restarts from the first directory page.
      userPageTokens.set([])
      options.consentUserSearchSet?.(value)
    },
    users: users.get,
  }
}

export type OidcAdminPageState = ReturnType<typeof oidcAdminPageStateCreate>
