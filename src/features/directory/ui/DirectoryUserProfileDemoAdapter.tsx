import type { DirectoryUserProfileViewState } from "./DirectoryUserProfileView.js"
import { DirectoryUserProfileView } from "./DirectoryUserProfileView.js"
import { directoryUserProfileDemoStateCreate } from "./directoryUserProfileDemoStateCreate.js"

/** Demo mount for the user profile screen: fixture adapter honouring `?as=` plus the shared view. */
export function DirectoryUserProfileDemoAdapter() {
  const screen = directoryUserProfileDemoStateCreate()
  const state: DirectoryUserProfileViewState = {
    asParam: screen.asParam,
    basePath: screen.basePath,
    confirmState: screen.confirmState,
    dialog: screen.dialog,
    dialogOpenSet: screen.dialogOpenSet,
    navigateTo: screen.navigateTo,
    organizationName: screen.organizationName,
    page: screen.page,
    tab: screen.tab,
    userId: screen.userId,
    withActor: screen.withActor,
  }
  return <DirectoryUserProfileView state={state} />
}
