import { useLocation } from "@solidjs/router"
import { createEffect, createSignal, untrack } from "solid-js"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { productionApiFetch } from "../../../ui/production/productionApiFetch.js"
import { productionErrorDetailGet } from "../../../ui/production/productionErrorDetailGet.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { productionOrganizationBasePathGet } from "../../../ui/production/productionOrganizationBasePathGet.js"
import { productionRealmIdResolve } from "../../../ui/production/productionRealmIdResolve.js"
import { productionSessionContextGet } from "../../../ui/production/productionSessionContextGet.js"
import type { ImpersonationAdminSession } from "./impersonationAdminAdapter.js"
import { impersonationAdminProductionAdapterCreate } from "./impersonationAdminProductionAdapterCreate.js"

/**
 * The minimal state behind the persistent shell banner. It only resolves whether the current
 * browser session is impersonated and offers the explicit end action; it never reads or holds
 * a session credential, and it renders nothing when there is no impersonation.
 */
export function impersonationAdminShellBannerStateCreate(options: {
  readonly confirm: (message: string) => boolean | Promise<boolean>
}) {
  const confirmAction = options.confirm
  const session = productionSessionContextGet()
  const fallbackRealmId = () => {
    const realm = session.guard.realm
    return typeof realm === "object" ? realm.realmId : ""
  }
  const baseUrl = typeof window === "undefined" ? "http://localhost" : window.location.origin
  const realmId = createSignalObject(untrack(fallbackRealmId))
  createEffect(fallbackRealmId, (fallback) => {
    void productionRealmIdResolve({
      baseUrl,
      domain: typeof window === "undefined" ? "localhost" : window.location.hostname,
      fallbackRealmId: fallback,
    }).then(realmId.set)
  })
  const adapter = impersonationAdminProductionAdapterCreate({
    baseUrl,
    fetch: productionApiFetch,
    realmId: realmId.get,
  })
  const active = createSignalObject<ImpersonationAdminSession | null>(null)
  /** A refused end, shown inside the banner; the banner never changes the page state. */
  const refusal = createSignalObject<ProductionErrorDetailValue | undefined>(undefined)
  const pending = createSignalObject(false)
  const [now, nowSet] = createSignal(Date.now())

  createEffect(realmId.get, (realm) => {
    if (realm.length === 0) {
      active.set(null)
      return
    }
    let current = true
    void untrack(adapter.activeGet).then((result) => {
      // A failed probe simply means no banner; it must never block the surrounding page.
      if (current) active.set(result.success ? result.data : null)
    })
    return () => {
      current = false
    }
  })

  // The countdown is only ticked while an impersonation is actually active.
  createEffect(
    () => active.get() !== null,
    (running) => {
      if (!running) return
      const timer = setInterval(() => nowSet(Date.now()), 1_000)
      return () => clearInterval(timer)
    },
  )

  const location = useLocation()

  return {
    active: active.get,
    eventsHref: (sessionId: string) => {
      const organization = session.guard.organization
      const organizationId = typeof organization === "object" ? organization.organizationId : undefined
      const base = productionOrganizationBasePathGet({
        organizationId,
        organizations: session.organizations,
        pathname: location.pathname,
      })
      return `${base}/activity?aggregateId=${encodeURIComponent(sessionId)}`
    },
    end: async () => {
      const current = active.get()
      if (current === null) return
      // Ending impersonation is destructive for the current browser session, so it is confirmed.
      const confirmed = await confirmAction(
        messageTranslate("admin.impersonation.endConfirm", { subject: current.subjectLabel }),
      )
      if (confirmed !== true) return
      pending.set(true)
      refusal.set(undefined)
      const result = await adapter.impersonationEnd(current.sessionId)
      pending.set(false)
      if (!result.success) {
        refusal.set(productionErrorDetailGet(result))
        return
      }
      active.set(null)
    },
    pending: pending.get,
    refusal: refusal.get,
    remainingSeconds: () => {
      const current = active.get()
      if (current === null) return 0
      return Math.max(0, Math.floor((current.expiresAt - now()) / 1_000))
    },
  }
}
