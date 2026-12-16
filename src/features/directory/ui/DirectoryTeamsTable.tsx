import { mdiChevronRight } from "@adaptive-ds/mdi/mdiChevronRight.js"
import { useNavigate } from "@solidjs/router"
import { For } from "solid-js"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#ui/table/Table.jsx"
import { AuthenticatedAvatar } from "../../../ui/authenticated/AuthenticatedAvatar.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { Team } from "../../teams/public/teamSchema.js"
import { directoryRowClickHandlerCreate } from "./directoryRowClickHandlerCreate.js"

function DirectoryTeamsRow(props: {
  readonly href: string
  readonly leader?: Team["leader"]
  readonly memberCount: number
  readonly name: string
  readonly slug: string
}) {
  const navigate = useNavigate()
  const leaderName = () => props.leader?.displayName ?? props.leader?.email ?? props.leader?.userId
  return (
    <TableRow
      class={`${authenticatedTableClasses.row} group/row relative cursor-pointer border-b`}
      onClick={directoryRowClickHandlerCreate(() => navigate(props.href))}
    >
      <TableCell class={authenticatedTableClasses.cell}>
        <a
          aria-label={messageTranslate("admin.teams.openTeam", { name: props.name })}
          class="font-medium hover:underline"
          href={props.href}
        >
          {props.name}
        </a>
      </TableCell>
      <TableCell class={`${authenticatedTableClasses.cell} hidden md:table-cell`}>
        <span class="font-mono text-xs text-muted-foreground">{props.slug}</span>
      </TableCell>
      <TableCell class={`${authenticatedTableClasses.cell} hidden sm:table-cell`}>
        {leaderName() === undefined ? (
          <span class="text-muted-foreground">—</span>
        ) : (
          <span class="flex min-w-0 items-center gap-1.5">
            <AuthenticatedAvatar class="size-6" name={leaderName() ?? ""} size="sm" />
            <span class="truncate" title={props.leader?.email ?? undefined}>
              {leaderName()}
            </span>
          </span>
        )}
      </TableCell>
      <TableCell class={`${authenticatedTableClasses.cell} whitespace-nowrap tabular-nums text-muted-foreground`}>
        {props.memberCount === 1
          ? messageTranslate("admin.teams.memberCountOne")
          : messageTranslate("admin.teams.memberCount", { count: props.memberCount })}
      </TableCell>
      <TableCell class={authenticatedTableClasses.action}>
        <AuthenticatedIconButton
          href={props.href}
          icon={mdiChevronRight}
          label={messageTranslate("admin.teams.openTeam", { name: props.name })}
        />
      </TableCell>
    </TableRow>
  )
}

/** Dense teams table; the whole row opens the team. The trailing "Unassigned" row lists people without a team. */
export function DirectoryTeamsTable(props: {
  readonly hrefGet: (slug: string) => string
  readonly teams: readonly Team[]
  readonly unassignedCount: number
}) {
  return (
    <div class={authenticatedTableClasses.frame}>
      <Table aria-label={messageTranslate("admin.teams.title")} class={authenticatedTableClasses.table}>
        <caption class="sr-only">{messageTranslate("admin.teams.title")}</caption>
        <TableHeader class={authenticatedTableClasses.header}>
          <TableRow class="border-b">
            <TableHead class={authenticatedTableClasses.head}>{messageTranslate("admin.teams.name")}</TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden md:table-cell`}>
              {messageTranslate("admin.teams.slug")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden sm:table-cell`}>
              {messageTranslate("admin.teams.leader")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>{messageTranslate("admin.teams.members")}</TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              <span class="sr-only">{messageTranslate("admin.users.directoryOpen")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <For each={props.teams}>
            {(team) => (
              <DirectoryTeamsRow
                href={props.hrefGet(team.slug)}
                leader={team.leader}
                memberCount={team.memberCount}
                name={team.name}
                slug={team.slug}
              />
            )}
          </For>
          <DirectoryTeamsRow
            href={props.hrefGet("unassigned")}
            memberCount={props.unassignedCount}
            name={messageTranslate("admin.teams.unassignedTitle")}
            slug={messageTranslate("admin.teams.unassignedSlug")}
          />
        </TableBody>
      </Table>
    </div>
  )
}
