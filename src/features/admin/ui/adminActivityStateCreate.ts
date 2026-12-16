import { createEffect, onCleanup, untrack } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { productionPageMemory } from "../../../ui/production/productionPageMemory.js"
import { productionPageReloadStateCreate } from "../../../ui/production/productionPageReloadStateCreate.js"
import type { Event } from "../../events/public/eventSchema.js"
import type { AdminActivityAdapter } from "./adminActivityAdapter.js"

/** The context accessors must reflect the live selection, not its initial value. */
export function adminActivityStateCreate(options: {
  readonly adapter: AdminActivityAdapter
  readonly realmId: () => string
  readonly organizationId: () => string | undefined
  readonly pageSize?: number
}) {
  const status = createSignalObject<"loading" | "ready" | "empty" | "error" | "permission-denied">("loading")
  const error = createSignalObject<string | undefined>(undefined)
  const events = createSignalObject<readonly Event[]>([])
  const tokens = createSignalObject<readonly string[]>([])
  const nextToken = createSignalObject<string | undefined>(undefined)
  let generation = 0
  let disposed = false
  const pageReload = productionPageReloadStateCreate()
  const load = async (token = tokens.get().at(-1)) => {
    const id = ++generation
    const realm = options.realmId()
    const organization = options.organizationId()
    const identity = `activity:${realm}:${organization ?? ""}`
    const memoryQuery = token ?? ""
    // A revisit of the same realm or organization and page restores its stored rows at once, then refetches.
    if (!pageReload.shows(identity)) {
      const snapshot = productionPageMemory.get<{ readonly events: readonly Event[]; readonly nextToken?: string }>(
        identity,
        memoryQuery,
      )
      if (snapshot !== undefined) {
        events.set([...snapshot.events])
        nextToken.set(snapshot.nextToken)
        pageReload.show(identity)
        status.set(snapshot.events.length === 0 ? "empty" : "ready")
      }
    }
    // Paging or refetching the same realm or organization keeps the last-good rows visible (dimmed).
    const attempt = pageReload.start(
      identity,
      status.get() === "ready" || status.get() === "empty" || pageReload.shows(identity),
    )
    if (!attempt.keepContent) {
      status.set("loading")
      events.set([])
    }
    error.set(undefined)
    nextToken.set(undefined)
    try {
      const query = { pageSize: options.pageSize ?? 20, ...(token ? { pageToken: token } : {}) }
      const result =
        organization !== undefined
          ? await options.adapter.organizationList(realm, organization, query)
          : await options.adapter.realmList(realm, query)
      if (disposed || id !== generation || realm !== options.realmId() || organization !== options.organizationId())
        return
      if (!result.success) {
        error.set(result.errorMessage)
        status.set(result.statusCode === 403 ? "permission-denied" : "error")
        return
      }
      events.set(result.data.items)
      nextToken.set(result.data.nextPageToken)
      status.set(result.data.items.length === 0 ? "empty" : "ready")
      productionPageMemory.set(identity, memoryQuery, {
        events: result.data.items,
        nextToken: result.data.nextPageToken,
      })
    } finally {
      attempt.finish(status.get() === "ready" || status.get() === "empty")
    }
  }
  createEffect(
    () => `${options.realmId()}:${options.organizationId()}`,
    () => {
      tokens.set([])
      void untrack(() => load(""))
    },
  )
  onCleanup(() => {
    disposed = true
    generation++
  })
  return {
    reloading: pageReload.reloading,
    status: status.get,
    error: error.get,
    events: events.get,
    hasNextPage: () => nextToken.get() !== undefined,
    hasPreviousPage: () => tokens.get().length > 0,
    retry: () => void load(),
    pageNext: () => {
      const token = nextToken.get()
      if (token === undefined || status.get() === "loading") return
      tokens.set([...tokens.get(), token])
      void load(token)
    },
    pagePrevious: () => {
      if (tokens.get().length === 0 || status.get() === "loading") return
      const previous = tokens.get().slice(0, -1)
      tokens.set(previous)
      void load(previous.at(-1) ?? "")
    },
  }
}
