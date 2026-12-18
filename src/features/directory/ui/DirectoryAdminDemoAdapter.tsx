import { Match, Switch } from "solid-js"
import { ConfirmDialog } from "../../../ui/confirm/ConfirmDialog.js"
import { DirectoryAdminUsersDemoAdapter } from "./DirectoryAdminUsersDemoAdapter.js"
import { DirectoryRealmAdministratorsDemoAdapter } from "./DirectoryRealmAdministratorsDemoAdapter.js"
import { DirectoryRolesView } from "./DirectoryRolesView.js"
import { DirectoryUserProfileDemoAdapter } from "./DirectoryUserProfileDemoAdapter.js"
import type { DirectoryAdminScreen } from "./directoryAdminScreenSchema.js"
import { directoryRolesDemoStateCreate } from "./directoryRolesDemoStateCreate.js"

/** Demo dispatch for directory screens; the roles screen renders fixture-backed roles. */
export function DirectoryAdminDemoAdapter(props: { readonly screen: DirectoryAdminScreen }) {
  return (
    <Switch>
      <Match when={props.screen === "users"}>
        <DirectoryAdminUsersDemoAdapter />
      </Match>
      <Match when={props.screen === "user-detail"}>
        <DirectoryUserProfileDemoAdapter />
      </Match>
      <Match when={props.screen === "roles"}>
        <DirectoryRolesDemoScreen />
      </Match>
      <Match when={props.screen === "realm-administrators"}>
        <DirectoryRealmAdministratorsDemoAdapter />
      </Match>
    </Switch>
  )
}

/** Owns the demo roles page state so fixture roles load only on the roles screen. */
function DirectoryRolesDemoScreen() {
  const roles = directoryRolesDemoStateCreate()
  return (
    <>
      <DirectoryRolesView state={roles.view} />
      <ConfirmDialog state={roles.confirmState} titleKey="admin.common.confirmTitle" />
    </>
  )
}
