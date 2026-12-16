import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedFormFooter } from "../../../ui/authenticated/AuthenticatedFormFooter.js"
import { AuthenticatedSettingsCard } from "../../../ui/authenticated/AuthenticatedSettingsCard.js"
import { AuthenticatedSettingsGrid } from "../../../ui/authenticated/AuthenticatedSettingsGrid.js"
import { AuthenticatedSettingsList } from "../../../ui/authenticated/AuthenticatedSettingsList.js"
import { AuthenticatedSettingsRow } from "../../../ui/authenticated/AuthenticatedSettingsRow.js"
import { authenticatedControlClasses } from "../../../ui/authenticated/authenticatedControlClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { projectAdminOverviewTabStateCreate } from "./projectAdminOverviewTabStateCreate.js"

/** Overview tab: name, the two enforcement flags with help text, and Save. */
export function ProjectDetailOverviewTab(props: {
  readonly owned: boolean
  readonly state: ReturnType<typeof projectAdminOverviewTabStateCreate>
}) {
  const state = props.state
  return (
    <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <form
        aria-label={messageTranslate("admin.projects.overview.settingsTitle")}
        class="grid min-w-0 gap-3"
        onSubmit={props.owned ? state.settingsSubmit : (event) => event.preventDefault()}
      >
        <AuthenticatedSettingsGrid>
          <AuthenticatedSettingsCard
            description={messageTranslate("admin.projects.overview.settingsDescription")}
            title={messageTranslate("admin.configuration.generalTitle")}
          >
            <AuthenticatedSettingsList>
              <AuthenticatedSettingsRow
                label={messageTranslate("admin.projects.list.name")}
                htmlFor="project-overview-name"
              >
                <AuthenticatedInput
                  disabled={!props.owned}
                  id="project-overview-name"
                  onInput={(event) => state.name.set(event.currentTarget.value)}
                  value={state.name.get()}
                />
              </AuthenticatedSettingsRow>
            </AuthenticatedSettingsList>
          </AuthenticatedSettingsCard>
          <AuthenticatedSettingsCard title={messageTranslate("admin.projects.detail.accessTab")}>
            <AuthenticatedSettingsList>
              <AuthenticatedSettingsRow
                label={messageTranslate("admin.projects.overview.authorizationTitle")}
                description={messageTranslate("admin.projects.detail.authorizationHelp").replace(/^[^:]+:\s*/, "")}
                htmlFor="project-authorization-required"
                inline
              >
                <input
                  checked={state.authorizationRequired.get()}
                  class={authenticatedControlClasses.checkbox}
                  disabled={!props.owned}
                  id="project-authorization-required"
                  onChange={(event) => state.authorizationRequired.set(event.currentTarget.checked)}
                  type="checkbox"
                />
              </AuthenticatedSettingsRow>
              <AuthenticatedSettingsRow
                label={messageTranslate("admin.projects.overview.projectAccessTitle")}
                description={messageTranslate("admin.projects.detail.projectAccessHelp").replace(/^[^:]+:\s*/, "")}
                htmlFor="project-access-required"
                inline
              >
                <input
                  checked={state.projectAccessRequired.get()}
                  class={authenticatedControlClasses.checkbox}
                  disabled={!props.owned}
                  id="project-access-required"
                  onChange={(event) => state.projectAccessRequired.set(event.currentTarget.checked)}
                  type="checkbox"
                />
              </AuthenticatedSettingsRow>
            </AuthenticatedSettingsList>
          </AuthenticatedSettingsCard>
        </AuthenticatedSettingsGrid>

        <Show when={props.owned}>
          <AuthenticatedFormFooter>
            <AuthenticatedButton
              disabled={state.page.pendingId() !== undefined}
              icon={mdiContentSave}
              type="submit"
              variant="filledBlue"
            >
              {messageTranslate("common.save")}
            </AuthenticatedButton>
          </AuthenticatedFormFooter>
        </Show>
      </form>
    </div>
  )
}
