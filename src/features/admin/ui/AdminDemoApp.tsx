import { useLocation, useNavigate } from "@solidjs/router"
import { type JSX } from "@solidjs/web"
import { createEffect } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { AuthenticatedShellFrame } from "../../../ui/authenticated/AuthenticatedShellFrame.js"
import { AuthenticatedSidebar } from "../../../ui/authenticated/AuthenticatedSidebar.js"
import { authenticatedAvatarColorGet } from "../../../ui/authenticated/authenticatedAvatarColorGet.js"
import { authenticatedNavigationClasses } from "../../../ui/authenticated/authenticatedNavigationClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionIdentityMenu } from "../../../ui/production/ProductionIdentityMenu.js"
import { ProductionOrganizationSwitcher } from "../../../ui/production/ProductionOrganizationSwitcher.js"
import { ProductionOrganizationTile } from "../../../ui/production/ProductionOrganizationTile.js"
import { adminDemoAppStateCreate } from "./adminDemoAppStateCreate.js"

function AdminDemoSidebar(props: {
  readonly collapsed: boolean
  readonly state: ReturnType<typeof adminDemoAppStateCreate>
}) {
  const state = props.state
  return (
    <AuthenticatedSidebar
      collapsed={props.collapsed}
      footer={
        <ProductionIdentityMenu
          collapsed={props.collapsed}
          name={messageTranslate("demo.nav.label")}
          onNavigate={state.destinationSelect}
          showProfile={false}
        />
      }
      header={
        <ProductionOrganizationSwitcher
          activeOrganizationId={state.organizationId()}
          activeScope={state.scope()}
          canAccessRealm={state.canAccessRealm()}
          collapsed={props.collapsed}
          error={undefined}
          onOrganizationSelect={state.organizationSelect}
          onRealmSelect={state.realmSelect}
          organizations={state.organizations}
          pending={false}
          realmId=""
          realmLabel={state.realmLabel()}
          switchable
        />
      }
      navigationLabel={messageTranslate("admin.navigation.label")}
      onCollapseToggle={state.shell.collapseToggle}
      notice={
        <p class="m-0 truncate rounded-sm border border-warning/40 bg-warning-soft px-2 py-0.5 text-center text-xs font-semibold text-warning">
          {messageTranslate("demo.nav.fixtureBadge")}
        </p>
      }
      onNavigate={state.destinationSelect}
      sections={state.sections()}
      suiteAppUrls={state.shell.suiteAppUrls()}
    />
  )
}

const demoAdminRedirectTable: Readonly<Record<string, string>> = {
  "/demo/admin": "/demo/admin/users",
  "/demo/admin/branding": "/demo/admin/configuration/branding",
  "/demo/admin/configuration": "/demo/admin/configuration/general",
  "/demo/admin/domains": "/demo/admin/configuration/domains",
  "/demo/admin/invitations": "/demo/admin/users?tab=invitations",
  "/demo/admin/machine-users": "/demo/admin/users?tab=service-accounts",
  "/demo/admin/memberships": "/demo/admin/users",
  "/demo/admin/overview": "/demo/admin/realm",
}

export function AdminDemoApp(props: { children?: JSX.Element }) {
  const state = adminDemoAppStateCreate()
  const location = useLocation()
  const navigate = useNavigate()
  createEffect(
    () => [state.access(), location.pathname] as const,
    ([access, pathname]) => {
      const asParam = access === "realm-admin" ? "" : `?as=${access}`
      const redirect = demoAdminRedirectTable[pathname]
      if (redirect !== undefined) navigate(`${redirect}${asParam}`, { replace: true })
    },
  )
  return (
    <AuthenticatedShellFrame
      drawerLabel={messageTranslate("admin.navigation.title")}
      shell={state.shell}
      sidebar={(collapsed) => <AdminDemoSidebar collapsed={collapsed()} state={state} />}
      topBarBrand={
        <a class="flex min-w-0 items-center gap-2 text-foreground no-underline" href="/demo/admin">
          <ProductionOrganizationTile
            imageUrl={undefined}
            label={state.scopeLabel()}
            tileClass={classMerge(
              authenticatedNavigationClasses.organizationTile,
              authenticatedAvatarColorGet(state.scopeLabel()),
            )}
          />
          <span class="min-w-0 truncate text-sm font-semibold">{state.scopeLabel()}</span>
        </a>
      }
    >
      {props.children}
    </AuthenticatedShellFrame>
  )
}
