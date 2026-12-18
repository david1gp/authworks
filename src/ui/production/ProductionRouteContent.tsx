import { Match, Switch } from "solid-js"
import * as v from "valibot"
import { AccountAccessProductionAdapter } from "../../features/account/ui/AccountAccessProductionAdapter.js"
import { AccountWorkspaceProductionAdapter } from "../../features/account/ui/AccountWorkspaceProductionAdapter.js"
import { AdminActivityProductionAdapter } from "../../features/admin/ui/AdminActivityProductionAdapter.js"
import { AdminProductionAdapter } from "../../features/admin/ui/AdminProductionAdapter.js"
import { adminScreenSchema } from "../../features/admin/ui/adminScreenSchema.js"
import { DirectoryAdminProductionAdapter } from "../../features/directory/ui/DirectoryAdminProductionAdapter.js"
import { directoryAdminScreenSchema } from "../../features/directory/ui/directoryAdminScreenSchema.js"
import { ImpersonationAdminProductionAdapter } from "../../features/impersonation/ui/ImpersonationAdminProductionAdapter.js"
import { MachineAdminProductionAdapter } from "../../features/machineUsers/ui/MachineAdminProductionAdapter.js"
import { machineAdminScreenSchema } from "../../features/machineUsers/ui/machineAdminScreenSchema.js"
import { ConsentProductionAdapter } from "../../features/oidc/ui/ConsentProductionAdapter.js"
import { OidcAdminProductionAdapter } from "../../features/oidc/ui/OidcAdminProductionAdapter.js"
import { oidcAdminScreenSchema } from "../../features/oidc/ui/oidcAdminScreenSchema.js"
import { OrganizationAdminProductionAdapter } from "../../features/organizations/ui/OrganizationAdminProductionAdapter.js"
import { organizationAdminScreenSchema } from "../../features/organizations/ui/organizationAdminScreenSchema.js"
import { ProjectAdminProductionAdapter } from "../../features/projects/ui/ProjectAdminProductionAdapter.js"
import { projectAdminScreenSchema } from "../../features/projects/ui/projectAdminScreenSchema.js"
import { ProductionStatePanel } from "./ProductionStatePanel.js"
import type { productionRouteAppStateCreate } from "./productionRouteAppStateCreate.js"

export function ProductionRouteContent(props: { state: ReturnType<typeof productionRouteAppStateCreate> }) {
  const realmId = () => {
    const guard = props.state.guardState()
    return guard.status === "authenticated" ? guard.realmId : undefined
  }
  // Organization screens carry the slug in the path; the adapter needs the resolved id,
  // which the guard context established from that slug (or the session default on realm paths).
  const guardOrganizationId = () => {
    const guard = props.state.guardState()
    return guard.status === "authenticated" ? guard.organizationId : undefined
  }
  const adminScreen = () => {
    if (props.state.shellKind() !== "admin") return undefined
    const parsed = v.safeParse(adminScreenSchema, props.state.screen()?.key)
    return parsed.success ? parsed.output : undefined
  }
  const projectScreen = () => {
    if (props.state.shellKind() !== "admin") return undefined
    const parsed = v.safeParse(projectAdminScreenSchema, props.state.screen()?.key)
    return parsed.success ? parsed.output : undefined
  }
  const organizationAdminScreen = () => {
    if (props.state.shellKind() !== "admin") return undefined
    const parsed = v.safeParse(organizationAdminScreenSchema, props.state.screen()?.key)
    return parsed.success ? parsed.output : undefined
  }
  const directoryScreen = () => {
    if (props.state.shellKind() !== "admin") return undefined
    const parsed = v.safeParse(directoryAdminScreenSchema, props.state.screen()?.key)
    return parsed.success ? parsed.output : undefined
  }

  const oidcAdminScreen = () => {
    if (props.state.shellKind() !== "admin") return undefined
    const parsed = v.safeParse(oidcAdminScreenSchema, props.state.screen()?.key)
    return parsed.success ? parsed.output : undefined
  }
  const machineAdminScreen = () => {
    if (props.state.shellKind() !== "admin") return undefined
    const parsed = v.safeParse(machineAdminScreenSchema, props.state.screen()?.key)
    return parsed.success ? parsed.output : undefined
  }
  const impersonationScreen = () => props.state.shellKind() === "admin" && props.state.screen()?.key === "impersonation"
  return (
    <Switch>
      {/* A failed route load replaces whatever screen the path names, so these come before the screen matches. */}
      <Match when={props.state.api.content === "loading"}>
        <ProductionStatePanel state="loading" />
      </Match>
      <Match when={props.state.api.content === "error"}>
        <ProductionStatePanel
          detail={props.state.api.errorMessage}
          errorDetail={props.state.api.errorDetail}
          onRetry={props.state.api.retry}
          state="error"
        />
      </Match>
      <Match when={props.state.shellKind() === "admin" && props.state.screen()?.key === "activity"}>
        <AdminActivityProductionAdapter />
      </Match>
      <Match when={impersonationScreen()}>
        <ImpersonationAdminProductionAdapter />
      </Match>
      <Match when={machineAdminScreen() !== undefined}>
        <MachineAdminProductionAdapter
          machineUserId={props.state.routeParam("machineUserId")}
          screen={machineAdminScreen()!}
        />
      </Match>
      <Match when={oidcAdminScreen() !== undefined}>
        <OidcAdminProductionAdapter clientId={props.state.routeParam("clientId")} screen={oidcAdminScreen()!} />
      </Match>
      <Match when={directoryScreen() !== undefined}>
        <DirectoryAdminProductionAdapter screen={directoryScreen()!} userId={props.state.routeParam("userId")} />
      </Match>
      <Match when={organizationAdminScreen() !== undefined}>
        <OrganizationAdminProductionAdapter
          organizationId={guardOrganizationId()}
          screen={organizationAdminScreen()!}
          section={props.state.routeParam("section")}
        />
      </Match>
      <Match when={projectScreen() !== undefined}>
        <ProjectAdminProductionAdapter projectId={props.state.routeParam("projectId")} screen={projectScreen()!} />
      </Match>
      <Match when={adminScreen() !== undefined}>
        <AdminProductionAdapter screen={adminScreen()!} />
      </Match>
      <Match when={props.state.screen()?.key === "overview" && props.state.shellKind() === "invitations"}>
        <AccountAccessProductionAdapter screen="invitations" />
      </Match>
      <Match when={props.state.screen()?.key === "accept" && props.state.shellKind() === "invitations"}>
        <AccountAccessProductionAdapter screen="invitation" />
      </Match>
      <Match
        when={
          props.state.screen()?.key === "overview" && props.state.shellKind() === "account" && realmId() !== undefined
        }
      >
        <AccountWorkspaceProductionAdapter realmId={realmId() as string} />
      </Match>
      <Match when={props.state.screen()?.key === "consent" && props.state.shellKind() === "focus"}>
        <ConsentProductionAdapter />
      </Match>
      <Match when={props.state.api.content === "empty" || props.state.api.content === "ready"}>
        <ProductionStatePanel state="empty" />
      </Match>
    </Switch>
  )
}
