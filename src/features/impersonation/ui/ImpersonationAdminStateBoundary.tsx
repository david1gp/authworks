import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"
import { authenticatedSignInAgainNavigate } from "../../../ui/authenticated/authenticatedSignInAgainNavigate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { ImpersonationAdminStatus } from "./impersonationAdminStatusSchema.js"

/** Renders the shared loading, error, denied, assurance, and nested-rejected states. */
export function ImpersonationAdminStateBoundary(props: {
  readonly children: JSX.Element
  readonly error?: string
  readonly onRetry: () => void
  /** True while a refetch keeps the previous content on screen. */
  readonly reloading?: boolean
  readonly status: ImpersonationAdminStatus
}) {
  const detail = () => {
    if (props.status === "permission-denied") return messageTranslate("admin.impersonation.permissionDenied")
    if (props.status === "assurance-required") return messageTranslate("admin.impersonation.assuranceRequired")
    if (props.status === "nested-rejected") return messageTranslate("admin.impersonation.nestedRejected")
    return props.error
  }
  const panelState = () => {
    if (props.status === "loading") return "loading" as const
    if (
      props.status === "permission-denied" ||
      props.status === "assurance-required" ||
      props.status === "nested-rejected" ||
      props.status === "expired"
    )
      return "inaccessible" as const
    return "error" as const
  }
  const title = () => {
    if (props.status === "permission-denied") return messageTranslate("admin.impersonation.permissionDeniedTitle")
    if (props.status === "assurance-required") return messageTranslate("admin.impersonation.assuranceRequiredTitle")
    if (props.status === "nested-rejected") return messageTranslate("admin.impersonation.nestedRejectedTitle")
    return undefined
  }

  return (
    <Show
      when={props.status === "ready"}
      fallback={
        <ProductionStatePanel
          detail={detail()}
          onRetry={props.status === "error" ? props.onRetry : undefined}
          onSignInAgain={
            props.status === "assurance-required" || props.status === "expired"
              ? authenticatedSignInAgainNavigate
              : undefined
          }
          state={panelState()}
          title={title()}
        />
      }
    >
      <ProductionReloadRegion reloading={props.reloading === true}>{props.children}</ProductionReloadRegion>
    </Show>
  )
}
