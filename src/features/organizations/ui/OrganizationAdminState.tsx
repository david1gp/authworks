import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"
import { authenticatedSignInAgainNavigate } from "../../../ui/authenticated/authenticatedSignInAgainNavigate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { OrganizationAdminStatus } from "./organizationAdminStatusSchema.js"

/** Renders the shared loading, empty, error, denied, and assurance states for administration pages. */
export function OrganizationAdminState(props: {
  readonly children: JSX.Element
  readonly emptyDetail: string
  readonly error?: string
  readonly onRetry: () => void
  /** True while a refetch keeps the previous content on screen. */
  readonly reloading?: boolean
  readonly status: OrganizationAdminStatus
}) {
  return (
    <Show
      when={props.status === "ready"}
      fallback={
        <ProductionStatePanel
          detail={
            props.status === "empty"
              ? props.emptyDetail
              : props.status === "permission-denied"
                ? messageTranslate("admin.organizations.permissionDenied")
                : props.status === "assurance-required"
                  ? messageTranslate("admin.organizations.assuranceRequired")
                  : props.error
          }
          onRetry={props.status === "error" ? props.onRetry : undefined}
          onSignInAgain={
            props.status === "assurance-required" || props.status === "expired"
              ? authenticatedSignInAgainNavigate
              : undefined
          }
          state={
            props.status === "loading"
              ? "loading"
              : props.status === "empty"
                ? "empty"
                : props.status === "permission-denied" ||
                    props.status === "assurance-required" ||
                    props.status === "expired"
                  ? "inaccessible"
                  : "error"
          }
          title={
            props.status === "permission-denied"
              ? messageTranslate("admin.organizations.permissionDeniedTitle")
              : props.status === "assurance-required"
                ? messageTranslate("admin.organizations.assuranceRequiredTitle")
                : undefined
          }
        />
      }
    >
      <ProductionReloadRegion reloading={props.reloading === true}>{props.children}</ProductionReloadRegion>
    </Show>
  )
}
