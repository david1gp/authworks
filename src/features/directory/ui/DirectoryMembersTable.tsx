import { For } from "solid-js"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#ui/table/Table.jsx"
import { AuthenticatedAvatar } from "../../../ui/authenticated/AuthenticatedAvatar.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { DirectoryEntry } from "../public/directoryEntrySchema.js"
import { DirectoryCopyValue } from "./DirectoryCopyValue.js"
import { directoryRoleLabelKeyGet } from "./directoryRoleLabelKeyGet.js"
import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"

/**
 * Dense table of people inside a team (or the unassigned group): avatar + name linking to the profile, email,
 * role badges, and a trailing slot for per-row icon actions (remove from team, assign to a team).
 */
export function DirectoryMembersTable(props: {
  readonly actions?: (entry: DirectoryEntry) => JSX.Element
  readonly actionsLabel: string
  readonly basePath: string
  readonly caption: string
  readonly entries: readonly DirectoryEntry[]
  readonly leaderUserId?: string
}) {
  const memberName = (entry: DirectoryEntry) => entry.user.displayName ?? entry.user.userName
  return (
    <div class={authenticatedTableClasses.frame}>
      <Table aria-label={props.caption} class={authenticatedTableClasses.table}>
        <caption class="sr-only">{props.caption}</caption>
        <TableHeader class={authenticatedTableClasses.header}>
          <TableRow class="border-b">
            <TableHead class={authenticatedTableClasses.head}>{messageTranslate("admin.users.displayName")}</TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden sm:table-cell`}>
              {messageTranslate("admin.users.email")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden md:table-cell`}>
              {messageTranslate("admin.users.directoryRole")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              <span class="sr-only">{props.actionsLabel}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <For each={props.entries}>
            {(entry) => (
              <TableRow class={`${authenticatedTableClasses.row} group/row border-b`}>
                <TableCell class={authenticatedTableClasses.cell}>
                  <span class="flex min-w-0 items-center gap-2">
                    <AuthenticatedAvatar
                      class="size-6"
                      name={memberName(entry)}
                      size="sm"
                      src={entry.user.pictureUrl}
                    />
                    <a
                      class="min-w-0 truncate font-medium hover:underline"
                      href={`${props.basePath}/users/${entry.user.id}`}
                    >
                      {memberName(entry)}
                    </a>
                    <Show when={props.leaderUserId === entry.user.id}>
                      <AuthenticatedChip label={messageTranslate("admin.teams.leaderBadge")} tone="accent" />
                    </Show>
                  </span>
                </TableCell>
                <TableCell class={`${authenticatedTableClasses.cell} hidden max-w-72 sm:table-cell`}>
                  <DirectoryCopyValue
                    class="text-muted-foreground"
                    copyLabel={messageTranslate("admin.users.email")}
                    value={entry.user.email}
                  />
                </TableCell>
                <TableCell class={`${authenticatedTableClasses.cell} hidden md:table-cell`}>
                  <span class="flex flex-wrap items-center gap-1">
                    <For each={entry.memberships[0]?.roles ?? []}>
                      {(role) => (
                        <AuthenticatedChip
                          label={messageTranslate(directoryRoleLabelKeyGet(role))}
                          tone={role === "owner" ? "accent" : "neutral"}
                        />
                      )}
                    </For>
                  </span>
                </TableCell>
                <TableCell class={authenticatedTableClasses.action}>{props.actions?.(entry)}</TableCell>
              </TableRow>
            )}
          </For>
        </TableBody>
      </Table>
    </div>
  )
}
