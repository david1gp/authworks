import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedCardGrid } from "../../../ui/authenticated/AuthenticatedCardGrid.js"
import { AuthenticatedCardList } from "../../../ui/authenticated/AuthenticatedCardList.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedEmptyState } from "../../../ui/authenticated/AuthenticatedEmptyState.js"
import { AuthenticatedEntityCard } from "../../../ui/authenticated/AuthenticatedEntityCard.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPageToolbar } from "../../../ui/authenticated/AuthenticatedPageToolbar.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSearchField } from "../../../ui/authenticated/AuthenticatedSearchField.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { AuthenticatedSkeleton } from "../../../ui/authenticated/AuthenticatedSkeleton.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import { ProjectAdminRefusalNotice } from "./ProjectAdminRefusalNotice.js"
import { ProjectFaviconImage } from "./ProjectFaviconImage.js"
import type { projectAdminListViewStateCreate } from "./projectAdminListViewStateCreate.js"
import { projectAdminStatusTone } from "./projectAdminStatusTone.js"

/** Project directory: header with create dialog, one toolbar row (search + status), and a responsive card grid. */
export function ProjectAdminListView(props: { readonly state: ReturnType<typeof projectAdminListViewStateCreate> }) {
  const state = props.state

  return (
    <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        actions={
          <AuthenticatedDialog
            description={messageTranslate("admin.projects.list.description")}
            onOpenChange={state.createOpenSet}
            open={state.createOpen()}
            title={messageTranslate("admin.projects.list.create")}
            triggerIcon={mdiPlus}
            triggerLabel={messageTranslate("admin.projects.list.create")}
            variant="filledBlue"
          >
            <form class="grid gap-4" onSubmit={(event) => void state.createSubmit(event)}>
              <div class="grid gap-1.5">
                <Label class="text-sm font-medium" for="project-name">
                  {messageTranslate("admin.projects.list.name")}
                </Label>
                <AuthenticatedInput
                  id="project-name"
                  onInput={(event) => state.name.set(event.currentTarget.value)}
                  value={state.name.get()}
                />
              </div>
              <Show when={state.page.organizations().length > 1}>
                <div class="grid gap-1.5">
                  <Label class="text-sm font-medium" for="project-organization">
                    {messageTranslate("admin.projects.detail.organization")}
                  </Label>
                  <AuthenticatedSelect
                    getOptions={() => state.page.organizations().map((organization) => organization.id)}
                    id="project-organization"
                    valueSignal={state.organizationId}
                    valueText={(id) => state.page.organizationName(id)}
                  />
                </div>
              </Show>
              <Show when={state.page.dialogErrorGet()}>
                {(detail) => <ProjectAdminRefusalNotice detail={detail()} />}
              </Show>
              <Show when={state.formError()}>
                {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
              </Show>
              <div class="flex justify-end gap-2">
                <AuthenticatedButton type="submit" variant="filledBlue">
                  {messageTranslate("admin.projects.list.create")}
                </AuthenticatedButton>
              </div>
            </form>
          </AuthenticatedDialog>
        }
        meta={
          <span class="tabular-nums">
            {messageTranslate("admin.projects.list.count", { count: state.page.projects().length })}
          </span>
        }
        title={messageTranslate("admin.projects.list.title")}
      />

      <AuthenticatedPageToolbar label={messageTranslate("admin.projects.list.title")}>
        <AuthenticatedSearchField
          class="w-full sm:w-72"
          onInput={state.searchInput}
          placeholder={messageTranslate("admin.projects.list.search")}
          value={state.search()}
        />
        <div class="w-full sm:w-40">
          <AuthenticatedSelect
            aria-label={messageTranslate("admin.projects.status")}
            getOptions={() => ["active", "inactive", "all"]}
            id="project-status"
            valueSignal={{ get: state.statusFilter, set: state.statusFilterSet }}
            valueText={(value) =>
              value === "all"
                ? messageTranslate("admin.projects.list.statusAll")
                : messageTranslate(`admin.projects.statusValue.${value as "active" | "inactive"}`)
            }
          />
        </div>
      </AuthenticatedPageToolbar>

      <Show
        when={state.page.status() === "ready" || state.page.status() === "empty"}
        fallback={
          <Show
            when={state.page.status() === "loading"}
            fallback={
              <ProductionStatePanel
                detail={state.page.error()}
                onRetry={state.page.status() === "error" ? state.page.reload : undefined}
                state={
                  state.page.status() === "permission-denied" ||
                  state.page.status() === "cross-tenant" ||
                  state.page.status() === "expired"
                    ? "inaccessible"
                    : "error"
                }
                title={messageTranslate("admin.projects.list.title")}
              />
            }
          >
            <AuthenticatedCardGrid>
              <AuthenticatedSkeleton class="h-28" index={0} />
              <AuthenticatedSkeleton class="h-28" index={1} />
              <AuthenticatedSkeleton class="h-28" index={2} />
            </AuthenticatedCardGrid>
          </Show>
        }
      >
        <ProductionReloadRegion reloading={state.page.reloading()}>
          <Show
            when={state.filteredProjects().length > 0}
            fallback={
              <div class="rounded-panel border border-border-subtle">
                <AuthenticatedEmptyState
                  description={messageTranslate("admin.projects.list.emptyDetail")}
                  title={messageTranslate("admin.projects.list.empty")}
                />
              </div>
            }
          >
            <AuthenticatedCardList label={messageTranslate("admin.projects.list.title")}>
              <For each={state.filteredProjects()}>
                {(project) => (
                  <AuthenticatedEntityCard
                    entityId={project.id}
                    footer={
                      <span class="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                        <span>
                          {messageTranslate("admin.projects.list.roles")}{" "}
                          <span class="font-medium text-foreground">{project.roleCount ?? 0}</span>
                        </span>
                        <span>
                          {messageTranslate("admin.projects.list.applications")}{" "}
                          <span class="font-medium text-foreground">{project.applicationCount ?? 0}</span>
                        </span>
                        <span class="ms-auto">
                          <AuthenticatedRelativeTime value={project.createdAt} />
                        </span>
                      </span>
                    }
                    href={state.projectHref(project.id)}
                    label={project.name}
                    leading={
                      <ProjectFaviconImage
                        faviconHref={state.page.projectFaviconHref}
                        name={project.name}
                        projectId={project.id}
                      />
                    }
                    status={
                      <AuthenticatedStatus
                        label={messageTranslate(`admin.projects.statusValue.${project.status}`)}
                        tone={projectAdminStatusTone(project.status)}
                      />
                    }
                    title={<span class="block truncate">{project.name}</span>}
                  >
                    <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span class="min-w-0 truncate text-xs text-muted-foreground">
                        {state.page.organizationName(project.organizationId)}
                      </span>
                      <AuthenticatedChip
                        label={messageTranslate(
                          project.organizationId === state.activeOrganizationId()
                            ? "admin.projects.detail.owned"
                            : "admin.projects.detail.shared",
                        )}
                        tone={project.organizationId === state.activeOrganizationId() ? "accent" : "neutral"}
                      />
                    </div>
                  </AuthenticatedEntityCard>
                )}
              </For>
            </AuthenticatedCardList>
          </Show>
        </ProductionReloadRegion>
      </Show>
    </div>
  )
}
