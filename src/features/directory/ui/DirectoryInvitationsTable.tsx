import { For, Show } from "solid-js"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#ui/table/Table.jsx"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { authenticatedIconRegistry } from "../../../ui/authenticated/authenticatedIconRegistry.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationInvitation } from "../../organizations/public/organizationInvitationSchema.js"
import { organizationAdminInvitationStatusTone } from "../../organizations/ui/organizationAdminInvitationStatusTone.js"
import { DirectoryCopyValue } from "./DirectoryCopyValue.js"
import { directoryRoleLabelKeyGet } from "./directoryRoleLabelKeyGet.js"

/**
 * Dense pending-invitations table. Revoking a pending invitation is an icon button; the page state asks for
 * confirmation before it mutates.
 */
export function DirectoryInvitationsTable(props: {
  readonly invitations: readonly OrganizationInvitation[]
  readonly onRevoke: (invitation: OrganizationInvitation) => void
  readonly pendingId: () => string | undefined
}) {
  return (
    <div class={authenticatedTableClasses.frame}>
      <Table
        aria-label={messageTranslate("admin.organizations.invitations.title")}
        class={authenticatedTableClasses.table}
      >
        <caption class="sr-only">{messageTranslate("admin.organizations.invitations.title")}</caption>
        <TableHeader class={authenticatedTableClasses.header}>
          <TableRow class="border-b">
            <TableHead class={authenticatedTableClasses.head}>
              {messageTranslate("admin.organizations.invitations.email")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              {messageTranslate("admin.organizations.memberships.roles")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden md:table-cell`}>
              {messageTranslate("admin.organizations.invitations.team")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden lg:table-cell`}>
              {messageTranslate("admin.organizations.invitations.invitedBy")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              {messageTranslate("admin.organizations.status")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden xl:table-cell`}>
              {messageTranslate("admin.users.directoryUserInvited")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden sm:table-cell`}>
              {messageTranslate("admin.organizations.invitations.expires")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              <span class="sr-only">{messageTranslate("admin.organizations.invitations.revoke")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <For each={props.invitations}>
            {(invitation) => (
              <TableRow class={`${authenticatedTableClasses.row} group/row border-b`}>
                <TableCell class={`${authenticatedTableClasses.cell} max-w-64`}>
                  <DirectoryCopyValue
                    class="font-medium"
                    copyLabel={messageTranslate("admin.organizations.invitations.email")}
                    value={invitation.email}
                  />
                </TableCell>
                <TableCell class={authenticatedTableClasses.cell}>
                  <span class="flex flex-wrap items-center gap-1">
                    <For each={invitation.roles}>
                      {(role) => (
                        <AuthenticatedChip
                          label={messageTranslate(directoryRoleLabelKeyGet(role))}
                          tone={role === "owner" ? "accent" : "neutral"}
                        />
                      )}
                    </For>
                  </span>
                </TableCell>
                <TableCell class={`${authenticatedTableClasses.cell} hidden text-muted-foreground md:table-cell`}>
                  {invitation.team?.name ?? messageTranslate("admin.organizations.invitations.teamNone")}
                </TableCell>
                <TableCell class={`${authenticatedTableClasses.cell} hidden text-muted-foreground lg:table-cell`}>
                  {invitation.invitedBy?.displayName ??
                    invitation.invitedBy?.email ??
                    messageTranslate("admin.userProfile.invitedByUnknown")}
                </TableCell>
                <TableCell class={authenticatedTableClasses.cell}>
                  <AuthenticatedStatus
                    label={messageTranslate(`admin.organizations.invitations.statusValue.${invitation.status}`)}
                    tone={organizationAdminInvitationStatusTone(invitation.status)}
                  />
                </TableCell>
                <TableCell
                  class={`${authenticatedTableClasses.cell} hidden whitespace-nowrap text-muted-foreground xl:table-cell`}
                >
                  <AuthenticatedRelativeTime value={invitation.createdAt} />
                </TableCell>
                <TableCell
                  class={`${authenticatedTableClasses.cell} hidden whitespace-nowrap text-muted-foreground sm:table-cell`}
                >
                  <AuthenticatedRelativeTime value={invitation.expiresAt} />
                </TableCell>
                <TableCell class={authenticatedTableClasses.action}>
                  <Show when={invitation.status === "pending"}>
                    <AuthenticatedIconButton
                      disabled={props.pendingId() === `invitation:${invitation.id}`}
                      icon={authenticatedIconRegistry.directoryInviteRevoke}
                      label={messageTranslate("admin.organizations.invitations.revoke")}
                      onClick={() => props.onRevoke(invitation)}
                      tone="danger"
                    />
                  </Show>
                </TableCell>
              </TableRow>
            )}
          </For>
        </TableBody>
      </Table>
    </div>
  )
}
