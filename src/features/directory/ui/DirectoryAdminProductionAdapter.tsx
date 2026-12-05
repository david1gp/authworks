import { Match, Switch } from "solid-js"
import { ConfirmDialog } from "../../../ui/confirm/ConfirmDialog.js"
import { DirectoryAdminUsersProductionAdapter } from "./DirectoryAdminUsersProductionAdapter.js"
import { DirectoryRealmAdministratorsProductionAdapter } from "./DirectoryRealmAdministratorsProductionAdapter.js"
import { DirectoryRolesView } from "./DirectoryRolesView.js"
import { DirectoryUserProfileProductionAdapter } from "./DirectoryUserProfileProductionAdapter.js"
import type { DirectoryAdminScreen } from "./directoryAdminScreenSchema.js"
import { directoryRolesProductionStateCreate } from "./directoryRolesProductionStateCreate.js"

/** Production dispatch for directory screens; the roles screen renders the roles page. */
export function DirectoryAdminProductionAdapter(props: {
  readonly screen: DirectoryAdminScreen
  readonly userId?: string
}) {
  return (
    <Switch>
      <Match when={props.screen === "users"}>
        <DirectoryAdminUsersProductionAdapter />
      </Match>
      <Match when={props.screen === "user-detail"}>
        <DirectoryUserProfileProductionAdapter userId={props.userId} />
      </Match>
      <Match when={props.screen === "roles"}>
        <DirectoryRolesProductionScreen />
      </Match>
      <Match when={props.screen === "realm-administrators"}>
        <DirectoryRealmAdministratorsProductionAdapter />
      </Match>
    </Switch>
  )
}

/**
 * Owns the roles page state, so its requests run only on the roles screen. Creating it in the
 * dispatcher would also load roles and the organization summary on every other directory screen.
 */
function DirectoryRolesProductionScreen() {
  const roles = directoryRolesProductionStateCreate()
  return (
    <>
      <DirectoryRolesView state={roles.view} />
      <ConfirmDialog state={roles.confirmState} titleKey="admin.common.confirmTitle" />
    </>
  )
}
