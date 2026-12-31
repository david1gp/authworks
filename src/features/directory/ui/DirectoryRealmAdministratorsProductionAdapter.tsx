import { DirectoryRealmAdministratorsView } from "./DirectoryRealmAdministratorsView.js"
import { directoryRealmAdministratorsProductionStateCreate } from "./directoryRealmAdministratorsProductionStateCreate.js"

export function DirectoryRealmAdministratorsProductionAdapter() {
  const screen = directoryRealmAdministratorsProductionStateCreate()
  return <DirectoryRealmAdministratorsView state={{ confirmState: screen.confirmState, view: screen.view }} />
}
