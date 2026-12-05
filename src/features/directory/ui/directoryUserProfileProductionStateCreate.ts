import { useLocation, useNavigate, useParams } from "@solidjs/router"
import { confirmStateCreate } from "../../../ui/confirm/confirmStateCreate.js"
import { productionApiFetch } from "../../../ui/production/productionApiFetch.js"
import { productionOrganizationBasePathGet } from "../../../ui/production/productionOrganizationBasePathGet.js"
import { productionSessionContextGet } from "../../../ui/production/productionSessionContextGet.js"
import type { DirectoryUserProfileAdapter } from "./directoryUserProfileAdapter.js"
import { directoryUserProfilePageStateCreate } from "./directoryUserProfilePageStateCreate.js"
import { directoryUserProfileProductionAdapterCreate } from "./directoryUserProfileProductionAdapterCreate.js"
import { directoryUserProfileDialogSelect, directoryUserProfileTabSelect } from "./directoryUserProfileUrlState.js"

/** Binds the user profile screen to realm-scoped browser clients and the active session context. */
export function directoryUserProfileProductionStateCreate(options: { readonly userId?: string } = {}) {
  const session = productionSessionContextGet()
  const location = useLocation()
  const navigate = useNavigate()
  const params = useParams<{ userId?: string }>()
  const realmId = () => {
    const realm = session.guard.realm
    return typeof realm === "object" ? realm.realmId : ""
  }
  const organizationId = () => {
    const organization = session.guard.organization
    return typeof organization === "object" ? organization.organizationId : ""
  }
  const organizationName = () => {
    const organizations = session.organizations
    return organizations.find((item) => item.id === organizationId())?.label ?? ""
  }
  const actorRoles = () => {
    const access = session.guard.access
    return access === "loading" ? [] : [...access.organizationRoles]
  }
  const actorRealmAdministrator = () => {
    const access = session.guard.access
    return access !== "loading" && access.realmAdministrator
  }
  const actorUserId = () => {
    const authentication = session.guard.authentication
    return typeof authentication === "object" ? authentication.userId : undefined
  }
  const adapter: DirectoryUserProfileAdapter = directoryUserProfileProductionAdapterCreate({
    baseUrl: typeof window === "undefined" ? "http://localhost" : window.location.origin,
    fetch: productionApiFetch,
    organizationId,
    realmId,
  })
  const confirmState = confirmStateCreate()
  // Production routes render through catch-all entries, so `useParams` carries no
  // `:userId`; prefer the explicit prop, which the route resolves from its own path
  // contract (same pattern as the machine-user and project screens).
  const userId = () => options.userId ?? params.userId
  const page = directoryUserProfilePageStateCreate(adapter, {
    actorOrganizationRoles: actorRoles,
    actorRealmAdministrator,
    actorUserId,
    confirm: confirmState.confirm,
    organizationId,
    realmId,
    userId,
  })

  const paramsSet = (mutate: (params: URLSearchParams) => void) => {
    const next = new URLSearchParams(location.search)
    mutate(next)
    const encoded = next.toString()
    navigate(`${location.pathname}${encoded.length === 0 ? "" : `?${encoded}`}`, { replace: true })
  }
  const dialogOpenSet =
    (dialog: "edit-profile" | "assign-roles" | "set-password" | "delete" | "purge" | undefined) => (open: boolean) => {
      // A newly opened dialog starts with a clean error slate; a previous surface's failure
      // must not linger into it (dialogs render the shared form error).
      if (open) page.formErrorClear()
      paramsSet((next) => {
        if (open && dialog !== undefined) next.set("dialog", dialog)
        else next.delete("dialog")
      })
    }

  return {
    get basePath() {
      return productionOrganizationBasePathGet({
        organizationId: organizationId() === "" ? undefined : organizationId(),
        organizations: session.organizations,
        pathname: location.pathname,
      })
    },
    confirmState,
    dialog: () => directoryUserProfileDialogSelect(location.search),
    dialogOpenSet,
    navigateTo: (href: string) => navigate(href),
    organizationName,
    page,
    tab: () => directoryUserProfileTabSelect(location.search),
    userId,
    withActor: (href: string) => href,
  }
}

export type DirectoryUserProfileProductionState = ReturnType<typeof directoryUserProfileProductionStateCreate>
