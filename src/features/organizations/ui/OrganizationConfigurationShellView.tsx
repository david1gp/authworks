import { mdiDomain } from "@adaptive-ds/mdi/mdiDomain.js"
import { mdiPaletteOutline } from "@adaptive-ds/mdi/mdiPaletteOutline.js"
import { mdiShieldLockOutline } from "@adaptive-ds/mdi/mdiShieldLockOutline.js"
import { mdiTuneVariant } from "@adaptive-ds/mdi/mdiTuneVariant.js"
import { Match, Show, Switch } from "solid-js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { AuthenticatedTabs } from "../../../ui/authenticated/AuthenticatedTabs.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { OrganizationConfigurationBrandingSection } from "./OrganizationConfigurationBrandingSection.js"
import { OrganizationConfigurationDomainsSection } from "./OrganizationConfigurationDomainsSection.js"
import { OrganizationConfigurationGeneralSection } from "./OrganizationConfigurationGeneralSection.js"
import { OrganizationConfigurationSignInSection } from "./OrganizationConfigurationSignInSection.js"
import type { organizationAdminPageStateCreate } from "./organizationAdminPageStateCreate.js"
import type { organizationAdminScreenStateCreate } from "./organizationAdminScreenStateCreate.js"
import { organizationAdminStatusTone } from "./organizationAdminStatusTone.js"
import type { organizationConfigurationBrandingStateCreate } from "./organizationConfigurationBrandingStateCreate.js"
import { organizationConfigurationCanEdit } from "./organizationConfigurationCanEdit.js"
import type { OrganizationConfigurationSection } from "./organizationConfigurationSectionSchema.js"

type ConfigurationPage = ReturnType<typeof organizationAdminPageStateCreate>
type ConfigurationScreen = ReturnType<typeof organizationAdminScreenStateCreate>
type ConfigurationBranding = ReturnType<typeof organizationConfigurationBrandingStateCreate>

/** Configuration shell: single header with organization facts, top tabs, read-only notice, and the active section. */
export function OrganizationConfigurationShellView(props: {
  readonly branding: ConfigurationBranding
  readonly canEdit: boolean
  readonly organizationRoles: readonly string[]
  readonly page: ConfigurationPage
  readonly realmAdministrator: boolean
  readonly screen: ConfigurationScreen
  readonly section: OrganizationConfigurationSection
}) {
  const basePath = () => props.screen.basePath()
  const sectionHref = (value: string) => `${basePath()}/configuration/${value}`
  const resolvedCanEdit = () =>
    props.canEdit &&
    organizationConfigurationCanEdit({
      organizationRoles: props.organizationRoles,
      realmAdministrator: props.realmAdministrator,
    })

  return (
    <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        meta={
          <Show when={props.page.organization()}>
            {(organization) => (
              <>
                <AuthenticatedStatus
                  label={messageTranslate(`admin.organizations.statusValue.${organization().status}`)}
                  tone={organizationAdminStatusTone(organization().status)}
                />
                <AuthenticatedCopyableId
                  label={messageTranslate("admin.configuration.identifier")}
                  value={organization().id}
                />
                <span>
                  {messageTranslate("admin.configuration.created")}:{" "}
                  <AuthenticatedRelativeTime value={organization().createdAt} />
                </span>
              </>
            )}
          </Show>
        }
        title={messageTranslate("admin.configuration.title")}
      />
      <AuthenticatedTabs
        active={props.section}
        items={[
          {
            href: sectionHref("general"),
            icon: mdiTuneVariant,
            label: messageTranslate("admin.configuration.generalTitle"),
            value: "general",
          },
          {
            href: sectionHref("branding"),
            icon: mdiPaletteOutline,
            label: messageTranslate("admin.configuration.brandingTitle"),
            value: "branding",
          },
          {
            href: sectionHref("sign-in"),
            icon: mdiShieldLockOutline,
            label: messageTranslate("admin.configuration.signInTitle"),
            value: "sign-in",
          },
          {
            href: sectionHref("domains"),
            icon: mdiDomain,
            label: messageTranslate("admin.configuration.domainsTitle"),
            value: "domains",
          },
        ]}
        label={messageTranslate("admin.configuration.title")}
      />
      {!resolvedCanEdit() && <AuthenticatedNotice message={messageTranslate("admin.configuration.readOnly")} />}
      <Switch>
        <Match when={props.section === "general"}>
          <OrganizationConfigurationGeneralSection
            canEdit={resolvedCanEdit()}
            page={props.page}
            screen={props.screen}
          />
        </Match>
        <Match when={props.section === "branding"}>
          <OrganizationConfigurationBrandingSection
            branding={props.branding}
            canEdit={resolvedCanEdit()}
            notice={props.page.notice()}
            organizationName={props.page.organization()?.name}
            refusal={props.page.actionErrorGet()}
            previewTheme={props.branding.previewTheme()}
            previewThemeSet={props.branding.previewThemeSet}
            reloading={props.page.reloading()}
            status={props.page.status()}
            statusError={props.page.error()}
            statusRetry={props.page.reload}
          />
        </Match>
        <Match when={props.section === "sign-in"}>
          <OrganizationConfigurationSignInSection canEdit={resolvedCanEdit()} page={props.page} screen={props.screen} />
        </Match>
        <Match when={props.section === "domains"}>
          <OrganizationConfigurationDomainsSection
            canEdit={resolvedCanEdit()}
            page={props.page}
            screen={props.screen}
          />
        </Match>
      </Switch>
    </div>
  )
}
