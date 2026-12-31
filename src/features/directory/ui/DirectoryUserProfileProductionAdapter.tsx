import type { DirectoryUserProfileViewState } from "./DirectoryUserProfileView.js"
import { DirectoryUserProfileView } from "./DirectoryUserProfileView.js"
import { directoryUserProfileProductionStateCreate } from "./directoryUserProfileProductionStateCreate.js"

export function DirectoryUserProfileProductionAdapter(props: { readonly userId?: string }) {
  const screen = directoryUserProfileProductionStateCreate({ userId: props.userId })
  const state: DirectoryUserProfileViewState = {
    asParam: undefined,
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
