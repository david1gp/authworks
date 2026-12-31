import type { DirectoryAdminUsersViewState } from "./DirectoryAdminUsersView.js"
import { DirectoryAdminUsersView } from "./DirectoryAdminUsersView.js"
import { directoryAdminUsersDialogsStateCreate } from "./directoryAdminUsersDialogsStateCreate.js"
import { directoryAdminUsersProductionStateCreate } from "./directoryAdminUsersProductionStateCreate.js"

export function DirectoryAdminUsersProductionAdapter() {
  const screen = directoryAdminUsersProductionStateCreate()
  const dialogs = directoryAdminUsersDialogsStateCreate({ page: screen.page, teams: screen.teams })
  const state: DirectoryAdminUsersViewState = {
    get basePath() {
      return screen.basePath
    },
    confirmState: screen.confirmState,
    dialogs,
    page: screen.page,
    teams: screen.teams,
    teamsDialogs: screen.teamsDialogs,
  }
  return <DirectoryAdminUsersView state={state} />
}
