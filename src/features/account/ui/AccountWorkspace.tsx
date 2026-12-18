import { type JSX } from "@solidjs/web"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { AccountPageHeader } from "./AccountPageHeader.js"
import { AccountSectionAnchorHeading } from "./AccountSectionAnchorHeading.js"
import { accountWorkspaceSectionIds } from "./accountWorkspaceSectionIds.js"

const sectionClass = "grid min-w-0 scroll-mt-14 gap-2 [&>*]:min-w-0"

/**
 * Full-width account workspace: a compact sticky page header (title, user, language/theme/sign-out) and five
 * anchored sections, each a small heading over a responsive grid of summary tiles.
 */
export function AccountWorkspace(props: {
  readonly access: JSX.Element
  readonly dangerZone: JSX.Element
  readonly devicesApplications: JSX.Element
  readonly headerActions?: JSX.Element
  readonly profile: JSX.Element
  readonly security: JSX.Element
  readonly userLabel?: string
}) {
  return (
    <div class="-mt-4 grid min-w-0 gap-0 pb-8 md:-mt-6 [&>*]:min-w-0" data-account-workspace>
      <AccountPageHeader
        actions={props.headerActions}
        meta={props.userLabel}
        title={messageTranslate("shell.nav.account")}
      />

      <div class="grid min-w-0 gap-5 pt-4 [&>*]:min-w-0">
        <section
          aria-labelledby="account-workspace-profile-title"
          class={sectionClass}
          id={accountWorkspaceSectionIds.profile}
        >
          <AccountSectionAnchorHeading
            id={accountWorkspaceSectionIds.profile}
            title={messageTranslate("shell.nav.profile")}
          />
          {props.profile}
        </section>

        <section
          aria-labelledby="account-workspace-security-title"
          class={sectionClass}
          id={accountWorkspaceSectionIds.security}
        >
          <AccountSectionAnchorHeading
            id={accountWorkspaceSectionIds.security}
            title={messageTranslate("shell.nav.security")}
          />
          {props.security}
        </section>

        <section
          aria-labelledby="account-workspace-devices-applications-title"
          class={sectionClass}
          id={accountWorkspaceSectionIds.devicesApplications}
        >
          <AccountSectionAnchorHeading
            id={accountWorkspaceSectionIds.devicesApplications}
            title={messageTranslate("account.workspace.devicesTitle")}
          />
          {props.devicesApplications}
        </section>

        <section
          aria-labelledby="account-workspace-access-title"
          class={sectionClass}
          id={accountWorkspaceSectionIds.access}
        >
          <AccountSectionAnchorHeading
            id={accountWorkspaceSectionIds.access}
            title={messageTranslate("shell.nav.access")}
          />
          {props.access}
        </section>

        <section
          aria-labelledby="account-workspace-danger-zone-title"
          class={sectionClass}
          id={accountWorkspaceSectionIds.dangerZone}
        >
          <AccountSectionAnchorHeading
            id={accountWorkspaceSectionIds.dangerZone}
            title={messageTranslate("account.delete.dangerZone")}
          />
          {props.dangerZone}
        </section>
      </div>
    </div>
  )
}
