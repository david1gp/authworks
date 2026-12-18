import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { AuthenticatedDensityContext } from "../authenticated/AuthenticatedDensityContext.js"
import { AuthenticatedShellFrame } from "../authenticated/AuthenticatedShellFrame.js"
import { AuthenticatedSidebar } from "../authenticated/AuthenticatedSidebar.js"
import { authenticatedAvatarColorGet } from "../authenticated/authenticatedAvatarColorGet.js"
import { authenticatedNavigationClasses } from "../authenticated/authenticatedNavigationClasses.js"
import type { MessageKey } from "../i18n/model/messageKeySchema.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { ProductionIdentityMenu } from "./ProductionIdentityMenu.js"
import { ProductionImpersonationBannerSlot } from "./ProductionImpersonationBannerSlot.js"
import { ProductionOrganizationSwitcher } from "./ProductionOrganizationSwitcher.js"
import { ProductionOrganizationTile } from "./ProductionOrganizationTile.js"
import { productionAuthenticatedShellStateCreate } from "./productionAuthenticatedShellStateCreate.js"

type ProductionAuthenticatedShellState = ReturnType<typeof productionAuthenticatedShellStateCreate>

function ProductionSidebar(props: { readonly collapsed: boolean; readonly state: ProductionAuthenticatedShellState }) {
  const state = props.state
  return (
    <AuthenticatedSidebar
      collapsed={props.collapsed}
      footer={
        <ProductionIdentityMenu
          collapsed={props.collapsed}
          name={state.session.actorLabel}
          onNavigate={state.destinationSelect}
          pictureUrl={state.session.actorPictureUrl}
          showProfile={state.showAccountNavigation()}
          signOutHref={state.signOutHref}
        />
      }
      header={
        <ProductionOrganizationSwitcher
          activeOrganizationId={state.organizationId()}
          activeScope={state.adminScope()}
          canAccessRealm={state.canAccessRealm()}
          collapsed={props.collapsed}
          error={state.organizationError()}
          onOrganizationSelect={state.organizationSelect}
          onRealmSelect={() => state.adminScopeSelect("realm")}
          organizations={state.session.organizations}
          pending={state.organizationSwitchPending()}
          realmId={state.realmId()}
          realmLabel={state.realmLabel()}
          switchable={state.organizationSwitchable()}
        />
      }
      navigationLabel={state.title()}
      onCollapseToggle={state.shell.collapseToggle}
      onNavigate={state.destinationSelect}
      sections={state.sections()}
      suiteAppUrls={state.suiteAppsVisible() ? state.shell.suiteAppUrls() : undefined}
    />
  )
}

function ProductionTopBarBrand(props: { readonly state: ProductionAuthenticatedShellState }) {
  const state = props.state
  return (
    <Show
      fallback={<span class="min-w-0 truncate text-sm font-semibold">{state.realmLabel()}</span>}
      when={state.adminScope() === "organization" ? state.activeOrganization() : undefined}
    >
      {(organization) => (
        <a class="flex min-w-0 items-center gap-2 text-foreground no-underline" href={state.homeHref()}>
          <ProductionOrganizationTile
            imageUrl={organization().imageUrl}
            label={organization().label}
            tileClass={classMerge(
              authenticatedNavigationClasses.organizationTile,
              authenticatedAvatarColorGet(organization().label),
            )}
          />
          <span class="min-w-0 truncate text-sm font-semibold" title={organization().label}>
            {organization().label}
          </span>
        </a>
      )}
    </Show>
  )
}

/**
 * Production authenticated frame. Contextual shells (administration, invitations) use the suite
 * shell: scope selector, labelled navigation, Apps and the user popover live in the sidebar (icon
 * rail when collapsed, drawer below `lg`). The account workspace renders its own toolbar and
 * therefore gets no shell chrome.
 */
export function ProductionAuthenticatedShell(props: {
  readonly children: JSX.Element
  readonly kind: "account" | "admin" | "invitations"
  readonly title: MessageKey
}) {
  const state = productionAuthenticatedShellStateCreate(
    () => props.kind,
    () => props.title,
  )

  return (
    <Show
      fallback={
        <div class="authenticated-canvas min-h-dvh">
          <ProductionImpersonationBannerSlot />
          <main class="authenticated-shell-main mx-auto w-full max-w-[1760px] px-4 py-4 md:px-6 md:py-6">
            <AuthenticatedDensityContext value="comfortable">{props.children}</AuthenticatedDensityContext>
          </main>
        </div>
      }
      when={state.isContextual()}
    >
      <AuthenticatedShellFrame
        banner={<ProductionImpersonationBannerSlot />}
        drawerLabel={state.title()}
        shell={state.shell}
        sidebar={(collapsed) => <ProductionSidebar collapsed={collapsed()} state={state} />}
        topBarBrand={<ProductionTopBarBrand state={state} />}
      >
        {props.children}
      </AuthenticatedShellFrame>
    </Show>
  )
}
