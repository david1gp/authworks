import { mdiChevronRight } from "@adaptive-ds/mdi/mdiChevronRight.js"
import { useNavigate } from "@solidjs/router"
import { For, Show } from "solid-js"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#ui/table/Table.jsx"
import { AuthenticatedAvatar } from "../../../ui/authenticated/AuthenticatedAvatar.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableSort } from "../../../ui/authenticated/authenticatedDataTableSort.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { DirectoryEntry } from "../public/directoryEntrySchema.js"
import { DirectoryCopyValue } from "./DirectoryCopyValue.js"
import { DirectorySortHeader } from "./DirectorySortHeader.js"
import { directoryAdminUserStatusTone } from "./directoryAdminUserStatusTone.js"
import { directoryOrganizationRolesGet } from "./directoryOrganizationRolesGet.js"
import { directoryRoleLabelKeyGet } from "./directoryRoleLabelKeyGet.js"
import { directoryRowClickHandlerCreate } from "./directoryRowClickHandlerCreate.js"
import { directoryUserCardRoleTextGet } from "./directoryUserCardRoleTextGet.js"

function DirectoryPeopleRow(props: {
  readonly entry: DirectoryEntry
  readonly href: string
  readonly organizationId: string
  readonly scope: "all" | "organization"
}) {
  const navigate = useNavigate()
  const user = () => props.entry.user
  const name = () => user().displayName ?? user().userName
  return (
    <TableRow
      class={`${authenticatedTableClasses.row} group/row relative cursor-pointer border-b`}
      data-entity-id={user().id}
      onClick={directoryRowClickHandlerCreate(() => navigate(props.href))}
    >
      <TableCell class={authenticatedTableClasses.cell}>
        <span class="flex min-w-0 items-center gap-2">
          <AuthenticatedAvatar class="size-6" name={name()} size="sm" src={user().pictureUrl} />
          <a class="min-w-0 truncate font-medium hover:underline" href={props.href}>
            {name()}
          </a>
          <Show when={user().state !== "active"}>
            <AuthenticatedStatus
              label={messageTranslate(`admin.users.lifecycle.${user().state}`)}
              tone={
                directoryAdminUserStatusTone(user().state) === "neutral"
                  ? "neutral"
                  : directoryAdminUserStatusTone(user().state)
              }
            />
          </Show>
        </span>
      </TableCell>
      <TableCell class={`${authenticatedTableClasses.cell} max-w-40`}>
        <DirectoryCopyValue
          class="text-muted-foreground"
          copyLabel={messageTranslate("admin.userProfile.username")}
          value={user().userName}
        />
      </TableCell>
      <TableCell class={`${authenticatedTableClasses.cell} max-w-64`}>
        <DirectoryCopyValue
          adornment={
            <Show when={!user().emailVerified}>
              <span
                aria-label={messageTranslate("admin.users.unverifiedEmail")}
                class="size-2 shrink-0 rounded-full bg-warning"
                role="img"
                title={messageTranslate("admin.users.unverifiedEmail")}
              />
            </Show>
          }
          copyLabel={messageTranslate("admin.users.email")}
          value={user().email}
        />
      </TableCell>
      <TableCell class={`${authenticatedTableClasses.cell} hidden whitespace-nowrap 2xl:table-cell`}>
        <DirectoryCopyValue
          class="tabular-nums text-muted-foreground"
          copyLabel={messageTranslate("admin.userProfile.phone")}
          value={user().phoneNumber}
        />
      </TableCell>
      <TableCell
        class={`${authenticatedTableClasses.cell} hidden whitespace-nowrap text-muted-foreground lg:table-cell`}
      >
        {props.entry.team?.name ?? messageTranslate("admin.users.directoryTeamUnassigned")}
      </TableCell>
      <TableCell class={authenticatedTableClasses.cell}>
        <Show
          when={props.scope === "organization"}
          fallback={
            <span class="block max-w-64 truncate text-xs text-muted-foreground">
              {directoryUserCardRoleTextGet(props.entry, props.organizationId, props.scope)}
            </span>
          }
        >
          <span class="flex flex-wrap items-center gap-1">
            <For each={directoryOrganizationRolesGet(props.entry, props.organizationId)}>
              {(role) => (
                <AuthenticatedChip
                  label={messageTranslate(directoryRoleLabelKeyGet(role))}
                  tone={role === "owner" ? "accent" : "neutral"}
                />
              )}
            </For>
          </span>
        </Show>
      </TableCell>
      <TableCell
        class={`${authenticatedTableClasses.cell} hidden whitespace-nowrap text-muted-foreground md:table-cell`}
      >
        <AuthenticatedRelativeTime
          fallback={<span>{messageTranslate("admin.users.directoryNever")}</span>}
          value={user().lastSignInAt}
        />
      </TableCell>
      <TableCell
        class={`${authenticatedTableClasses.cell} hidden whitespace-nowrap text-muted-foreground xl:table-cell`}
      >
        <AuthenticatedRelativeTime value={user().createdAt} />
      </TableCell>
      <TableCell class={authenticatedTableClasses.action}>
        <AuthenticatedIconButton
          href={props.href}
          icon={mdiChevronRight}
          label={messageTranslate("admin.users.directoryOpenProfile", { name: name() })}
        />
      </TableCell>
    </TableRow>
  )
}

/**
 * Dense full-width people table: avatar + name, username, email, phone, team, role badges, last sign-in and
 * creation time. Copy buttons surface on row hover/focus; the whole row opens the profile.
 */
export function DirectoryPeopleTable(props: {
  readonly entries: readonly DirectoryEntry[]
  readonly onSortChange: (sort: AuthenticatedDataTableSort) => void
  readonly organizationId: string
  readonly profileHref: (userId: string) => string
  readonly scope: "all" | "organization"
  readonly sort: AuthenticatedDataTableSort
}) {
  return (
    <div class={authenticatedTableClasses.frame}>
      <Table aria-label={messageTranslate("admin.users.directoryTabPeople")} class={authenticatedTableClasses.table}>
        <caption class="sr-only">{messageTranslate("admin.users.directoryTabPeople")}</caption>
        <TableHeader class={authenticatedTableClasses.header}>
          <TableRow class="border-b">
            <DirectorySortHeader
              label={messageTranslate("admin.users.displayName")}
              onSortChange={props.onSortChange}
              sort={props.sort}
              sortKey="userName"
            />
            <TableHead class={authenticatedTableClasses.head}>
              {messageTranslate("admin.userProfile.username")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>{messageTranslate("admin.users.email")}</TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden 2xl:table-cell`}>
              {messageTranslate("admin.userProfile.phone")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden lg:table-cell`}>
              {messageTranslate("admin.users.directoryTeamColumn")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              {messageTranslate("admin.users.directoryRole")}
            </TableHead>
            <DirectorySortHeader
              label={messageTranslate("admin.users.directoryLastSignIn")}
              onSortChange={props.onSortChange}
              sort={props.sort}
              sortKey="lastSignInAt"
            />
            <DirectorySortHeader
              label={messageTranslate("admin.users.directoryCreated")}
              onSortChange={props.onSortChange}
              sort={props.sort}
              sortKey="createdAt"
            />
            <TableHead class={authenticatedTableClasses.head}>
              <span class="sr-only">{messageTranslate("admin.users.directoryOpen")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <For each={props.entries}>
            {(entry) => (
              <DirectoryPeopleRow
                entry={entry}
                href={props.profileHref(entry.user.id)}
                organizationId={props.organizationId}
                scope={props.scope}
              />
            )}
          </For>
        </TableBody>
      </Table>
    </div>
  )
}
