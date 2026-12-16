import { mdiChevronRight } from "@adaptive-ds/mdi/mdiChevronRight.js"
import { mdiKeyOutline } from "@adaptive-ds/mdi/mdiKeyOutline.js"
import { useNavigate } from "@solidjs/router"
import { For } from "solid-js"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#ui/table/Table.jsx"
import { AuthenticatedAvatar } from "../../../ui/authenticated/AuthenticatedAvatar.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { MachineUser } from "../../machineUsers/public/machineUserSchema.js"
import { machineUserStatusTone } from "../../machineUsers/ui/machineUserStatusTone.js"
import { DirectoryCopyValue } from "./DirectoryCopyValue.js"
import { directoryRowClickHandlerCreate } from "./directoryRowClickHandlerCreate.js"

function DirectoryServiceAccountRow(props: { readonly account: MachineUser; readonly basePath: string }) {
  const navigate = useNavigate()
  const href = () => `${props.basePath}/machine-users/${props.account.id}`
  return (
    <TableRow
      class={`${authenticatedTableClasses.row} group/row relative cursor-pointer border-b`}
      onClick={directoryRowClickHandlerCreate(() => navigate(href()))}
    >
      <TableCell class={authenticatedTableClasses.cell}>
        <span class="flex min-w-0 items-center gap-2">
          <AuthenticatedAvatar class="size-6" name={props.account.displayName} size="sm" />
          <a class="min-w-0 truncate font-medium hover:underline" href={href()}>
            {props.account.displayName}
          </a>
        </span>
      </TableCell>
      <TableCell class={`${authenticatedTableClasses.cell} hidden max-w-56 sm:table-cell`}>
        <DirectoryCopyValue
          class="font-mono text-xs text-muted-foreground"
          copyLabel={messageTranslate("admin.users.directoryServiceAccountUserName")}
          value={props.account.userName}
        />
      </TableCell>
      <TableCell class={authenticatedTableClasses.cell}>
        <AuthenticatedStatus
          label={messageTranslate(`admin.machine.statusValue.${props.account.status}`)}
          tone={machineUserStatusTone(props.account.status)}
        />
      </TableCell>
      <TableCell
        class={`${authenticatedTableClasses.cell} hidden whitespace-nowrap text-muted-foreground md:table-cell`}
      >
        <AuthenticatedRelativeTime value={props.account.createdAt} />
      </TableCell>
      <TableCell class={authenticatedTableClasses.action}>
        <span class="inline-flex items-center gap-0.5">
          <AuthenticatedIconButton
            href={`${props.basePath}/machine-credentials?machineUserId=${encodeURIComponent(props.account.id)}`}
            icon={mdiKeyOutline}
            label={messageTranslate("shell.nav.credentialsTokens")}
          />
          <AuthenticatedIconButton
            href={href()}
            icon={mdiChevronRight}
            label={messageTranslate("admin.users.directoryOpen")}
          />
        </span>
      </TableCell>
    </TableRow>
  )
}

/** Dense service-account table: the row opens the machine user, a key icon opens its credentials. */
export function DirectoryServiceAccountsTable(props: {
  readonly accounts: readonly MachineUser[]
  readonly basePath: string
}) {
  return (
    <div class={authenticatedTableClasses.frame}>
      <Table
        aria-label={messageTranslate("admin.users.directoryTabServiceAccounts")}
        class={authenticatedTableClasses.table}
      >
        <caption class="sr-only">{messageTranslate("admin.users.directoryTabServiceAccounts")}</caption>
        <TableHeader class={authenticatedTableClasses.header}>
          <TableRow class="border-b">
            <TableHead class={authenticatedTableClasses.head}>
              {messageTranslate("admin.users.directoryServiceAccountName")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden sm:table-cell`}>
              {messageTranslate("admin.users.directoryServiceAccountUserName")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              {messageTranslate("admin.users.directoryServiceAccountStatus")}
            </TableHead>
            <TableHead class={`${authenticatedTableClasses.head} hidden md:table-cell`}>
              {messageTranslate("admin.users.directoryCreated")}
            </TableHead>
            <TableHead class={authenticatedTableClasses.head}>
              <span class="sr-only">{messageTranslate("admin.users.directoryOpen")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <For each={props.accounts}>
            {(account) => <DirectoryServiceAccountRow account={account} basePath={props.basePath} />}
          </For>
        </TableBody>
      </Table>
    </div>
  )
}
