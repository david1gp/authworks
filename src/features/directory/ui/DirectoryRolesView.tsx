import { mdiArrowRight } from "@adaptive-ds/mdi/mdiArrowRight.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDeleteOutline } from "@adaptive-ds/mdi/mdiDeleteOutline.js"
import { mdiPencil } from "@adaptive-ds/mdi/mdiPencil.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { AuthenticatedSkeleton } from "../../../ui/authenticated/AuthenticatedSkeleton.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorDetail } from "../../../ui/production/ProductionErrorDetail.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { OrganizationRole } from "../../organizations/public/organizationRoleSchema.js"
import type { ProjectRole } from "../../projects/public/projectRoleSchema.js"
import { directoryRoleIconGet } from "./directoryRoleIconGet.js"
import type { DirectoryRolesProjectEntry } from "./directoryRolesAdapter.js"
import type { DirectoryRolesViewState } from "./directoryRolesViewStateCreate.js"

/** Shared stateless roles view: a dense organization roles table plus one compact role table per project. */
export function DirectoryRolesView(props: { readonly state: DirectoryRolesViewState }) {
  const state = props.state
  const page = () => state.page

  const organizationColumns: readonly AuthenticatedDataTableColumn<OrganizationRole>[] = [
    {
      cell: (role) => (
        <span class="flex items-center gap-2 font-medium">
          <Icon aria-hidden="true" class="size-4 shrink-0 text-accent" path={directoryRoleIconGet(role.id)} />
          {role.name}
        </span>
      ),
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.directoryRole"),
      key: "role",
    },
    {
      cell: (role) => (
        <span class="text-muted-foreground">{messageTranslate(`admin.roles.orgRole.${role.id}.description`)}</span>
      ),
      class: "min-w-[16rem]",
      header: messageTranslate("admin.roles.column.description"),
      key: "description",
    },
    {
      align: "end",
      cell: (role) => <span class="tabular-nums">{page().memberCount(role.id) ?? 0}</span>,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.teams.members"),
      key: "members",
    },
  ]

  const projectColumns = (entry: DirectoryRolesProjectEntry): readonly AuthenticatedDataTableColumn<ProjectRole>[] => [
    {
      cell: (role) => <span class="font-medium">{role.displayName}</span>,
      header: messageTranslate("admin.roles.dialog.displayName"),
      key: "displayName",
    },
    {
      cell: (role) => (
        <span class="font-mono text-sm text-muted-foreground" title={role.key}>
          {role.key}
        </span>
      ),
      header: messageTranslate("admin.roles.dialog.key"),
      key: "key",
    },
    {
      cell: (role) => <span>{role.group ?? messageTranslate("admin.roles.groupFallback")}</span>,
      header: messageTranslate("admin.roles.dialog.group"),
      key: "group",
    },
    ...(page().canManage() && entry.owned
      ? [
          {
            align: "end" as const,
            cell: (role: ProjectRole) => (
              <span class="flex flex-nowrap justify-end gap-1">
                <AuthenticatedIconButton
                  class="size-7"
                  disabled={page().pendingId() !== undefined}
                  icon={mdiPencil}
                  label={messageTranslate("admin.roles.edit")}
                  onClick={() => state.editRoleOpenSet(entry.project.id, role.id)(true)}
                />
                <AuthenticatedIconButton
                  class="size-7"
                  disabled={page().pendingId() !== undefined}
                  icon={mdiDeleteOutline}
                  label={messageTranslate("admin.roles.delete")}
                  onClick={() => void page().roleDelete(entry.project.id, role.id)}
                  tone="danger"
                />
              </span>
            ),
            class: authenticatedTableClasses.action,
            header: messageTranslate("admin.redesign.actions"),
            key: "actions",
          },
        ]
      : []),
  ]

  const projectGroup = (entry: DirectoryRolesProjectEntry) => (
    <AuthenticatedSection class="shadow-none" label={entry.project.name}>
      <div class="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-1.5">
        <h2 class="m-0 text-sm font-semibold">
          <a
            class="inline-flex items-center gap-1 text-accent hover:underline"
            href={state.projectHref(entry.project.id)}
          >
            {entry.project.name}
            <Icon aria-hidden="true" class="size-4" path={mdiArrowRight} />
          </a>
        </h2>
        <AuthenticatedChip
          label={messageTranslate(entry.owned ? "admin.roles.projects.owned" : "admin.roles.projects.shared")}
          tone={entry.owned ? "accent" : "neutral"}
        />
        <div class="ms-auto">
          <Show when={page().canManage() && entry.owned}>
            <AuthenticatedButton
              icon={mdiPlus}
              onClick={() => state.newRoleOpenSet(entry.project.id)(true)}
              variant="outline"
            >
              {messageTranslate("admin.roles.projects.newRole")}
            </AuthenticatedButton>
          </Show>
        </div>
      </div>
      <AuthenticatedDataTable
        bare
        caption={entry.project.name}
        columns={projectColumns(entry)}
        empty={() => (
          <div class="px-4 py-3">
            <ProductionStatePanel compact detail={messageTranslate("admin.roles.rolesEmpty")} state="empty" />
          </div>
        )}
        rowKey={(role) => role.id}
        rows={entry.roles}
      />
    </AuthenticatedSection>
  )

  return (
    <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        description={messageTranslate("admin.roles.description")}
        title={messageTranslate("admin.roles.title")}
      />
      <Show when={page().actionRefusal()}>{(refusal) => <ProductionErrorDetail detail={refusal()} />}</Show>
      <Show
        when={page().status() !== "loading"}
        fallback={
          <div aria-label={messageTranslate("common.loading")} class="grid gap-3" role="status">
            <AuthenticatedSkeleton class="h-40" />
            <AuthenticatedSkeleton class="h-48" index={1} />
          </div>
        }
      >
        <Show
          when={page().status() === "ready" || page().status() === "empty"}
          fallback={
            <ProductionStatePanel
              detail={page().error()}
              onRetry={page().status() === "error" ? page().reload : undefined}
              state={
                page().status() === "permission-denied" || page().status() === "cross-tenant" ? "inaccessible" : "error"
              }
              title={messageTranslate("admin.roles.title")}
            />
          }
        >
          <ProductionReloadRegion reloading={page().reloading()}>
            <div class="grid gap-3">
              <AuthenticatedSection
                class="shadow-none"
                label={messageTranslate("admin.roles.organizationRoles.title")}
                title={messageTranslate("admin.roles.organizationRoles.title")}
              >
                <AuthenticatedDataTable
                  bare
                  caption={messageTranslate("admin.roles.organizationRoles.title")}
                  columns={organizationColumns}
                  rowHref={(role) => state.usersHref(role.id)}
                  rowKey={(role) => role.id}
                  rows={page().organizationRoles()}
                />
              </AuthenticatedSection>

              <Show
                when={page().entries().length > 0}
                fallback={
                  <AuthenticatedSection
                    class="shadow-none"
                    label={messageTranslate("admin.roles.projects.title")}
                    title={messageTranslate("admin.roles.projects.title")}
                  >
                    <div class="px-4 py-3">
                      <ProductionStatePanel
                        detail={messageTranslate("admin.roles.empty.description")}
                        state="empty"
                        title={messageTranslate("admin.roles.empty.title")}
                      />
                      <div class="mt-3 flex justify-center">
                        <a
                          class="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-background px-3 text-sm font-medium hover:bg-hover"
                          href={state.projectsHref()}
                        >
                          <Icon aria-hidden="true" class="size-4" path={mdiArrowRight} />
                          {messageTranslate("admin.roles.empty.createProjects")}
                        </a>
                      </div>
                    </div>
                  </AuthenticatedSection>
                }
              >
                <For each={page().entries()}>{(entry) => projectGroup(entry)}</For>
              </Show>
            </div>

            <AuthenticatedDialog
              description={messageTranslate(
                state.isEditing() ? "admin.roles.dialog.editDescription" : "admin.roles.dialog.newDescription",
              )}
              onOpenChange={(open) => {
                if (!open) state.dialogClose()
              }}
              open={state.dialogOpen()}
              title={messageTranslate(
                state.isEditing() ? "admin.roles.dialog.editTitle" : "admin.roles.dialog.newTitle",
              )}
            >
              <form class="grid gap-4" onSubmit={(event) => void state.dialogSubmit(event)}>
                <Show when={!state.isEditing() && state.dialogEntry() === undefined}>
                  <div class="grid gap-1.5">
                    <Label class="text-sm font-medium" for="role-project">
                      {messageTranslate("admin.roles.dialog.project")}
                    </Label>
                    <AuthenticatedSelect
                      getOptions={() =>
                        page()
                          .entries()
                          .map((entry) => entry.project.id)
                      }
                      id="role-project"
                      valueSignal={state.projectId}
                      valueText={(id) => page().entry(id)?.project.name ?? id}
                    />
                  </div>
                </Show>
                <div class="grid gap-1.5">
                  <Label class="text-sm font-medium" for="role-display-name">
                    {messageTranslate("admin.roles.dialog.displayName")}
                  </Label>
                  <AuthenticatedInput
                    id="role-display-name"
                    onInput={(event) => state.displayNameInput(event.currentTarget.value)}
                    value={state.displayName.get()}
                  />
                </div>
                <div class="grid gap-1.5">
                  <Label class="text-sm font-medium" for="role-key">
                    {messageTranslate("admin.roles.dialog.key")}
                  </Label>
                  <AuthenticatedInput
                    aria-describedby="role-key-hint"
                    disabled={state.isEditing()}
                    id="role-key"
                    onInput={(event) => {
                      state.keyTouched.set(true)
                      state.key.set(event.currentTarget.value)
                    }}
                    value={state.key.get()}
                  />
                  <p class="text-xs text-muted-foreground" id="role-key-hint">
                    {messageTranslate("admin.roles.dialog.keyHint")}
                  </p>
                </div>
                <div class="grid gap-1.5">
                  <Label class="text-sm font-medium" for="role-group">
                    {messageTranslate("admin.roles.dialog.group")}
                  </Label>
                  <AuthenticatedInput
                    id="role-group"
                    onInput={(event) => state.group.set(event.currentTarget.value)}
                    value={state.group.get()}
                  />
                </div>
                <Show when={state.formError()}>
                  {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
                </Show>
                <Show when={page().formRefusal()}>{(refusal) => <ProductionErrorDetail detail={refusal()} />}</Show>
                <div class="flex justify-end gap-2">
                  <AuthenticatedButton
                    disabled={page().pendingId() !== undefined}
                    icon={mdiContentSave}
                    type="submit"
                    variant="filledBlue"
                  >
                    {messageTranslate("common.save")}
                  </AuthenticatedButton>
                </div>
              </form>
            </AuthenticatedDialog>
          </ProductionReloadRegion>
        </Show>
      </Show>
    </div>
  )
}
