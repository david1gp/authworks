import { Match, Switch } from "solid-js"
import { ConfirmDialog } from "../../../ui/confirm/ConfirmDialog.js"
import { DirectoryAdminUsersDemoAdapter } from "./DirectoryAdminUsersDemoAdapter.js"
import { DirectoryRealmAdministratorsDemoAdapter } from "./DirectoryRealmAdministratorsDemoAdapter.js"
import { DirectoryRolesView } from "./DirectoryRolesView.js"
import { DirectoryUserProfileDemoAdapter } from "./DirectoryUserProfileDemoAdapter.js"
import type { DirectoryAdminScreen } from "./directoryAdminScreenSchema.js"
import { directoryRolesDemoStateCreate } from "./directoryRolesDemoStateCreate.js"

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

function DirectoryRolesDemoScreen() {
  const roles = directoryRolesDemoStateCreate()
  return (
    <>
      <DirectoryRolesView state={roles.view} />
      <ConfirmDialog state={roles.confirmState} titleKey="admin.common.confirmTitle" />
    </>
  )
}
