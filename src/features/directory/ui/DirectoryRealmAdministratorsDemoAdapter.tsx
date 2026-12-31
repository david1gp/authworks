import { DirectoryRealmAdministratorsView } from "./DirectoryRealmAdministratorsView.js"
import { directoryRealmAdministratorsDemoStateCreate } from "./directoryRealmAdministratorsDemoStateCreate.js"

export function DirectoryRealmAdministratorsDemoAdapter() {
  const screen = directoryRealmAdministratorsDemoStateCreate()
  return (
    <div class="grid min-w-0 gap-4 [&>*]:min-w-0">
      <DirectoryRealmAdministratorsView state={{ confirmState: screen.confirmState, view: screen.view }} />
    </div>
  )
}
