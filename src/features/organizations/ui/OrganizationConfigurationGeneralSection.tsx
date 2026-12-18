import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDelete } from "@adaptive-ds/mdi/mdiDelete.js"
import { mdiDeleteOutline } from "@adaptive-ds/mdi/mdiDeleteOutline.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { OrganizationAdminNotice } from "./OrganizationAdminNotice.js"
import { OrganizationAdminState } from "./OrganizationAdminState.js"
import { OrganizationConfigurationField } from "./OrganizationConfigurationField.js"
import type { organizationAdminPageStateCreate } from "./organizationAdminPageStateCreate.js"
import type { organizationAdminScreenStateCreate } from "./organizationAdminScreenStateCreate.js"

type ConfigurationPage = ReturnType<typeof organizationAdminPageStateCreate>
type ConfigurationScreen = ReturnType<typeof organizationAdminScreenStateCreate>

const metadataGridClass = "grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-4"

/**
 * General section: name form, metadata table, and lifecycle actions in a two-column grid on wide screens.
 * Lifecycle changes are icon buttons; deactivate/reactivate confirm through the page state, removal asks for
 * the organization name first.
 */
export function OrganizationConfigurationGeneralSection(props: {
  readonly canEdit: boolean
  readonly page: ConfigurationPage
  readonly screen: ConfigurationScreen
}) {
  const confirmName = createSignalObject("")
  const removeOpen = createSignalObject(false)
  const nameMatches = () => confirmName.get().trim() === (props.page.organization()?.name ?? "")
  const removeConfirm = () => {
    confirmName.set("")
    removeOpen.set(true)
  }
  const removeRun = () => {
    removeOpen.set(false)
    void props.page.organizationLifecycleSet("removed")
  }

  return (
    <OrganizationAdminState
      emptyDetail={messageTranslate("admin.organizations.configuration.generalDescription")}
      error={props.page.error()}
      onRetry={props.page.reload}
      reloading={props.page.reloading()}
      status={props.page.status()}
    >
      <OrganizationAdminNotice notice={props.page.notice()} refusal={props.page.actionErrorGet()} />
      <Show when={props.page.organization()}>
        {(organization) => (
          <div class="grid min-w-0 items-start gap-3 xl:grid-cols-2 [&>*]:min-w-0">
            <AuthenticatedSection
              description={messageTranslate("admin.configuration.nameDescription")}
              padded
              title={messageTranslate("admin.configuration.nameTitle")}
            >
              <form
                class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
                onSubmit={props.screen.organizationRenameSubmit}
              >
                <OrganizationConfigurationField
                  for="configuration-organization-name"
                  label={messageTranslate("admin.organizations.list.name")}
                >
                  <AuthenticatedInput
                    disabled={!props.canEdit}
                    id="configuration-organization-name"
                    onInput={(event) => props.screen.form.detailName.set(event.currentTarget.value)}
                    value={props.screen.form.detailName.get()}
                  />
                </OrganizationConfigurationField>
                <AuthenticatedButton
                  disabled={!props.canEdit || props.page.pendingId() !== undefined}
                  icon={mdiContentSave}
                  type="submit"
                  variant="filledBlue"
                >
                  {messageTranslate("common.save")}
                </AuthenticatedButton>
              </form>
            </AuthenticatedSection>

            <AuthenticatedSection
              class="xl:row-span-2"
              description={messageTranslate("admin.organizations.metadata.description")}
              title={messageTranslate("admin.organizations.metadata.title")}
            >
              <div class="grid gap-2 py-2">
                <Show
                  when={props.page.metadata().length > 0}
                  fallback={
                    <p class="m-0 px-4 py-1 text-sm text-muted-foreground">
                      {messageTranslate("admin.organizations.metadata.empty")}
                    </p>
                  }
                >
                  <div
                    aria-hidden="true"
                    class={`${metadataGridClass} text-xs font-medium text-muted-foreground max-sm:hidden`}
                  >
                    <span>{messageTranslate("admin.organizations.metadata.key")}</span>
                    <span>{messageTranslate("admin.organizations.metadata.value")}</span>
                    <span />
                  </div>
                  <ul class="m-0 grid list-none gap-1 p-0">
                    <For each={props.page.metadata()}>
                      {(entry) => {
                        const draft = () => props.screen.form.metadataEdits.get()[entry.key]
                        const dirty = () => draft() !== undefined && draft() !== entry.value
                        const busy = () => props.page.pendingId() === `metadata:${entry.key}`
                        return (
                          <li>
                            <form
                              class={`${metadataGridClass} max-sm:grid-cols-[minmax(0,1fr)_auto]`}
                              onSubmit={(event) => {
                                event.preventDefault()
                                props.screen.metadataEditSubmit(entry.key, entry.value)
                              }}
                            >
                              <p
                                class="m-0 min-w-0 truncate font-mono text-sm font-medium max-sm:col-span-2"
                                title={entry.key}
                              >
                                {entry.key}
                              </p>
                              <AuthenticatedInput
                                aria-label={entry.key}
                                disabled={!props.canEdit}
                                id={`configuration-metadata-${entry.key}`}
                                onInput={(event) =>
                                  props.screen.metadataEditInput(entry.key, event.currentTarget.value)
                                }
                                value={draft() ?? entry.value}
                              />
                              <Show when={props.canEdit}>
                                <div class="flex items-center gap-1">
                                  <Show when={dirty()}>
                                    <AuthenticatedButton
                                      disabled={busy()}
                                      icon={mdiContentSave}
                                      type="submit"
                                      variant="filledBlue"
                                    >
                                      {messageTranslate("common.save")}
                                    </AuthenticatedButton>
                                  </Show>
                                  <AuthenticatedIconButton
                                    disabled={busy()}
                                    icon={mdiDeleteOutline}
                                    label={messageTranslate("admin.organizations.metadata.remove")}
                                    onClick={() => props.screen.metadataRemove(entry.key)}
                                    tone="danger"
                                  />
                                </div>
                              </Show>
                            </form>
                          </li>
                        )
                      }}
                    </For>
                  </ul>
                </Show>
                <Show when={props.screen.form.validationMessage.get()}>
                  {(validationMessage) => (
                    <div class="px-4">
                      <AuthenticatedNotice message={validationMessage()} tone="danger" />
                    </div>
                  )}
                </Show>
                <Show when={props.canEdit}>
                  <form
                    class="grid gap-2 border-t border-line-subtle px-4 pt-3 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] sm:items-end"
                    onSubmit={props.screen.metadataSubmit}
                  >
                    <OrganizationConfigurationField
                      for="configuration-metadata-key"
                      label={messageTranslate("admin.organizations.metadata.key")}
                    >
                      <AuthenticatedInput
                        id="configuration-metadata-key"
                        onInput={(event) => props.screen.metadataKeySet(event.currentTarget.value)}
                        value={props.screen.form.metadataKey.get()}
                      />
                    </OrganizationConfigurationField>
                    <OrganizationConfigurationField
                      for="configuration-metadata-value"
                      label={messageTranslate("admin.organizations.metadata.value")}
                    >
                      <AuthenticatedInput
                        id="configuration-metadata-value"
                        onInput={(event) => props.screen.metadataValueSet(event.currentTarget.value)}
                        value={props.screen.form.metadataValue.get()}
                      />
                    </OrganizationConfigurationField>
                    <AuthenticatedButton
                      disabled={props.page.pendingId() !== undefined}
                      icon={mdiContentSave}
                      type="submit"
                      variant="filledBlue"
                    >
                      {messageTranslate("admin.organizations.metadata.save")}
                    </AuthenticatedButton>
                  </form>
                </Show>
              </div>
            </AuthenticatedSection>

            <Show when={props.canEdit}>
              <AuthenticatedSection
                actions={
                  <>
                    <Show when={organization().status !== "active"}>
                      <AuthenticatedIconButton
                        disabled={props.page.pendingId() !== undefined}
                        icon={mdiCheckCircle}
                        label={messageTranslate("admin.configuration.reactivate")}
                        onClick={() => void props.page.organizationLifecycleSet("active")}
                      />
                    </Show>
                    <Show when={organization().status === "active"}>
                      <AuthenticatedIconButton
                        disabled={props.page.pendingId() !== undefined}
                        icon={mdiCancel}
                        label={messageTranslate("admin.configuration.deactivate")}
                        onClick={() => void props.page.organizationLifecycleSet("inactive")}
                        tone="danger"
                      />
                    </Show>
                    <Show when={organization().status !== "removed"}>
                      <AuthenticatedIconButton
                        disabled={props.page.pendingId() !== undefined}
                        icon={mdiDelete}
                        label={messageTranslate("admin.configuration.remove")}
                        onClick={removeConfirm}
                        tone="danger"
                      />
                    </Show>
                  </>
                }
                description={messageTranslate("admin.configuration.dangerDescription")}
                title={messageTranslate("admin.configuration.dangerTitle")}
              >
                {null}
              </AuthenticatedSection>
            </Show>
          </div>
        )}
      </Show>

      <AuthenticatedDialog
        description={messageTranslate("admin.organizations.lifecycle.removeConfirm")}
        disabled={!nameMatches()}
        onOpenChange={removeOpen.set}
        open={removeOpen.get()}
        title={messageTranslate("admin.configuration.remove")}
      >
        <div class="grid gap-3">
          <div class="grid gap-1.5">
            <Label for="configuration-confirm-name">{messageTranslate("admin.configuration.typeName")}</Label>
            <AuthenticatedInput
              id="configuration-confirm-name"
              onInput={(event) => confirmName.set(event.currentTarget.value)}
              value={confirmName.get()}
            />
            <Show when={confirmName.get().length > 0 && !nameMatches()}>
              <AuthenticatedNotice message={messageTranslate("admin.configuration.typeNameInvalid")} tone="danger" />
            </Show>
          </div>
          <div class="flex justify-end gap-2">
            <AuthenticatedButton onClick={() => removeOpen.set(false)} variant="outline">
              {messageTranslate("common.cancel")}
            </AuthenticatedButton>
            <AuthenticatedButton disabled={!nameMatches()} icon={mdiDelete} onClick={removeRun} variant="filledRed">
              {messageTranslate("common.continue")}
            </AuthenticatedButton>
          </div>
        </div>
      </AuthenticatedDialog>
    </OrganizationAdminState>
  )
}
