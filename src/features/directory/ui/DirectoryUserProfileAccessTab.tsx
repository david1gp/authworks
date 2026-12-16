import { mdiBriefcaseOutline } from "@adaptive-ds/mdi/mdiBriefcaseOutline.js"
import { mdiDeleteOutline } from "@adaptive-ds/mdi/mdiDeleteOutline.js"
import { mdiPlus } from "@adaptive-ds/mdi/mdiPlus.js"
import { For, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedEmptyState } from "../../../ui/authenticated/AuthenticatedEmptyState.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationRoleId } from "../../organizations/public/organizationRoleIdSchema.js"
import { DirectoryHoverCopyId } from "./DirectoryHoverCopyId.js"
import type { DirectoryUserProfileViewState } from "./DirectoryUserProfileView.js"
import { directoryRoleIconGet } from "./directoryRoleIconGet.js"
import { directoryRoleLabelKeyGet } from "./directoryRoleLabelKeyGet.js"

type MembershipRow = NonNullable<
  ReturnType<DirectoryUserProfileViewState["page"]["profileGet"]>
>["access"] extends infer Access
  ? Access extends { readonly memberships: readonly (infer Entry)[] }
    ? Entry
    : never
  : never
type AssignmentRow = ReturnType<DirectoryUserProfileViewState["page"]["assignmentGroups"]>[number]

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i

/** Opens the assign-roles dialog data: loads the projects and the roles of the first project. */
async function dialogAssignOpen(state: DirectoryUserProfileViewState) {
  await state.page.projectsEnsure()
  const projects = state.page.projectsGet()
  if (projects.length > 0) await state.page.assignRolesLoad(projects[0]?.id ?? "")
}

function RoleChips(props: { readonly roles: readonly OrganizationRoleId[] }) {
  return (
    <span class="flex flex-wrap items-center gap-1.5">
      <For each={[...props.roles]}>
        {(role) => (
          <AuthenticatedChip
            icon={directoryRoleIconGet(role)}
            label={messageTranslate(directoryRoleLabelKeyGet(role))}
            tone="accent"
          />
        )}
      </For>
    </span>
  )
}

/** Access tab: one flat panel for the organization role, team, and inviter, then dense membership and project role tables. */
export function DirectoryUserProfileAccessTab(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const can = () => page().permissionsGet()
  const membership = () => page().organizationMembershipGet()
  const assignments = () => page().assignmentGroups()

  const membershipColumns: readonly AuthenticatedDataTableColumn<MembershipRow>[] = [
    {
      cell: (entry) => <span class="font-medium">{entry.organizationName}</span>,
      header: messageTranslate("admin.userProfile.membershipOrganization"),
      key: "organization",
    },
    {
      cell: (entry) => <RoleChips roles={entry.roles} />,
      header: messageTranslate("admin.userProfile.membershipRoles"),
      key: "roles",
    },
    {
      cell: (entry) => <AuthenticatedRelativeTime value={entry.createdAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.userProfile.memberSince"),
      key: "since",
    },
  ]

  const assignmentColumns = (): readonly AuthenticatedDataTableColumn<AssignmentRow>[] => [
    {
      cell: (assignment) => (
        <span class="inline-flex min-w-0 items-center gap-2">
          <Icon aria-hidden="true" class="size-4 shrink-0 text-accent" path={mdiBriefcaseOutline} />
          <Show
            when={uuidPattern.test(assignment.projectName)}
            fallback={<span class="truncate font-medium">{assignment.projectName}</span>}
          >
            <DirectoryHoverCopyId
              label={messageTranslate("admin.redesign.projectId")}
              value={assignment.projectName}
            />
          </Show>
        </span>
      ),
      header: messageTranslate("admin.userProfile.assignRolesProject"),
      key: "project",
    },
    {
      cell: (assignment) => (
        <span class="flex flex-wrap items-center gap-1.5">
          <For each={assignment.roles}>{(role) => <AuthenticatedChip label={role.displayName} tone="neutral" />}</For>
        </span>
      ),
      header: messageTranslate("admin.userProfile.assignRolesRoles"),
      key: "roles",
    },
    ...(can().manageProjectAssignments
      ? [
          {
            align: "end" as const,
            cell: (assignment: AssignmentRow) => (
              <AuthenticatedIconButton
                disabled={page().pendingIdGet() !== undefined}
                icon={mdiDeleteOutline}
                label={messageTranslate("admin.userProfile.projectRolesRemove")}
                onClick={() => void page().assignmentRemove(assignment.assignmentId, assignment.projectName)}
                tone="danger"
              />
            ),
            class: authenticatedTableClasses.action,
            header: messageTranslate("admin.redesign.actions"),
            key: "actions",
          },
        ]
      : []),
  ]

  const teamScope = () => page().teamScopeGet()
  const currentTeam = () => page().userTeamGet()
  const teamOptions = () =>
    teamScope() === "admin" ? page().teamsGet() : teamScope() === "leader" ? page().leaderTeamsGet() : []
  const invitedBy = () => page().invitedByGet()

  const teamField = () => (
    <Show
      when={teamScope() !== "none"}
      fallback={
        <Show
          when={currentTeam() ?? undefined}
          fallback={<AuthenticatedChip label={messageTranslate("admin.userProfile.teamUnassigned")} tone="neutral" />}
        >
          {(team) => <AuthenticatedChip label={team().name} tone="accent" />}
        </Show>
      }
    >
      <span class="grid max-w-72 font-normal">
        <AuthenticatedSelect
          aria-label={messageTranslate("admin.teams.changeTeam")}
          disabled={page().pendingIdGet() !== undefined}
          getOptions={() => ["", ...teamOptions().map((team) => team.id)]}
          id="profile-team-select"
          valueSignal={{
            get: () => currentTeam()?.id ?? "",
            set: (value: string) => {
              void page().teamAssignSubmit(value === "" ? null : value)
            },
          }}
          valueText={(value) =>
            value === ""
              ? messageTranslate("admin.userProfile.teamUnassigned")
              : (teamOptions().find((team) => team.id === value)?.name ?? value)
          }
        />
      </span>
    </Show>
  )

  const invitedByField = () => (
    <Show
      when={invitedBy() ?? undefined}
      fallback={<span class="font-normal text-muted-foreground">{messageTranslate("admin.userProfile.invitedByUnknown")}</span>}
    >
      {(inviter) => (
        <span class="font-normal">
          <span class="font-medium">{inviter().displayName ?? inviter().email ?? inviter().userId}</span>
          <Show when={inviter().displayName !== undefined && inviter().email !== undefined}>
            <span class="text-muted-foreground"> {inviter().email}</span>
          </Show>{" "}
          <span class="text-muted-foreground">
            <AuthenticatedRelativeTime value={inviter().invitedAt} />
          </span>
        </span>
      )}
    </Show>
  )

  return (
    <div class="grid gap-3">
      <Show when={props.state.dialog() === undefined ? page().formErrorGet() : undefined}>
        {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
      </Show>

      <AuthenticatedSection
        class="shadow-none"
        description={messageTranslate("admin.userProfile.organizationRoleDescription")}
        padded
        title={messageTranslate("admin.userProfile.organizationRoleTitle")}
      >
        <Show
          when={membership()}
          fallback={
            <AuthenticatedEmptyState
              actions={
                <Show when={can().manageOrganizationRole}>
                  <AuthenticatedButton icon={mdiPlus} onClick={() => void page().membershipAdd()} variant="outline">
                    {messageTranslate("admin.userProfile.membershipAdd")}
                  </AuthenticatedButton>
                </Show>
              }
              description={messageTranslate("admin.userProfile.notMember")}
              title={messageTranslate("admin.userProfile.membershipsTitle")}
            />
          }
        >
          {(membershipEntry) => (
            <div class="grid gap-4">
              <div
                aria-label={messageTranslate("admin.userProfile.organizationRoleTitle")}
                class="flex flex-wrap gap-2"
                role="radiogroup"
              >
                <For each={["owner", "admin", "member", "guest"] as const}>
                  {(role) => (
                    <label class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-border-subtle bg-background px-2.5 text-sm hover:bg-hover has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:font-medium has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
                      <input
                        checked={membershipEntry().roles.includes(role)}
                        class="sr-only"
                        disabled={
                          !can().manageOrganizationRole ||
                          (role === "owner" &&
                            !page().actorGet().realmAdministrator &&
                            !page().actorGet().organizationRoles.includes("owner")) ||
                          page().pendingIdGet() !== undefined
                        }
                        name="organization-role"
                        onChange={() => void page().organizationRoleSingleSet(role)}
                        type="radio"
                      />
                      <Icon aria-hidden="true" class="size-4 shrink-0 text-accent" path={directoryRoleIconGet(role)} />
                      <span>{messageTranslate(directoryRoleLabelKeyGet(role))}</span>
                    </label>
                  )}
                </For>
              </div>
              <AuthenticatedFieldList
                fields={[
                  { label: messageTranslate("admin.userProfile.team"), value: teamField() },
                  { label: messageTranslate("admin.userProfile.invitedBy"), value: invitedByField() },
                ]}
              />
            </div>
          )}
        </Show>
      </AuthenticatedSection>

      <Show when={page().actorGet().realmAdministrator}>
        <AuthenticatedSection
          class="shadow-none"
          label={messageTranslate("admin.userProfile.membershipsTitle")}
          title={messageTranslate("admin.userProfile.membershipsTitle")}
        >
          <AuthenticatedDataTable
            bare
            caption={messageTranslate("admin.userProfile.membershipsTitle")}
            columns={membershipColumns}
            empty={() => <AuthenticatedEmptyState title={messageTranslate("admin.userProfile.membershipEmpty")} />}
            rowKey={(entry) => `${entry.organizationName}:${entry.createdAt}`}
            rows={page().profileGet()?.access?.memberships ?? []}
          />
        </AuthenticatedSection>
      </Show>

      <AuthenticatedSection
        actions={
          <Show when={can().assignRoles}>
            <AuthenticatedButton
              icon={mdiPlus}
              onClick={() => {
                props.state.dialogOpenSet("assign-roles")(true)
                void dialogAssignOpen(props.state)
              }}
              variant="outline"
            >
              {messageTranslate("admin.userProfile.assignRoles")}
            </AuthenticatedButton>
          </Show>
        }
        class="shadow-none"
        label={messageTranslate("admin.userProfile.projectRolesTitle")}
        title={messageTranslate("admin.userProfile.projectRolesTitle")}
      >
        <AuthenticatedDataTable
          bare
          caption={messageTranslate("admin.userProfile.projectRolesTitle")}
          columns={assignmentColumns()}
          empty={() => <AuthenticatedEmptyState title={messageTranslate("admin.userProfile.projectRolesEmpty")} />}
          rowKey={(assignment) => assignment.assignmentId}
          rows={assignments()}
        />
      </AuthenticatedSection>
    </div>
  )
}
