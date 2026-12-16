import { mdiAccountGroupOutline } from "@adaptive-ds/mdi/mdiAccountGroupOutline.js"
import { mdiArchiveOutline } from "@adaptive-ds/mdi/mdiArchiveOutline.js"
import { mdiFileDocumentEditOutline } from "@adaptive-ds/mdi/mdiFileDocumentEditOutline.js"
import { mdiReceiptTextOutline } from "@adaptive-ds/mdi/mdiReceiptTextOutline.js"
import { mdiShieldCheckOutline } from "@adaptive-ds/mdi/mdiShieldCheckOutline.js"
import type { AuthenticatedSuiteAppUrls } from "./authenticatedSuiteAppUrls.js"

/** The other suite apps pinned in the sidebar "Apps" section (this app is never listed). Product names are not translated. */
export const authenticatedSuiteApps: readonly {
  readonly key: keyof AuthenticatedSuiteAppUrls
  readonly label: string
  readonly icon: string
}[] = [
  { key: "billing", label: "Abrechnung", icon: mdiReceiptTextOutline },
  { key: "offers", label: "Angebote", icon: mdiFileDocumentEditOutline },
  { key: "atlas", label: "Atlas", icon: mdiShieldCheckOutline },
  { key: "crm", label: "CRM", icon: mdiAccountGroupOutline },
  { key: "archive", label: "Archive", icon: mdiArchiveOutline },
]
