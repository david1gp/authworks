import * as v from "valibot"
import type { Result } from "#result"
import { createSignalObject } from "#ui/utils/createSignalObject.js"
import { organizationDiscoveryResponseSchema } from "../../features/organizations/public/organizationDiscoveryResponseSchema.js"
import { organizationListResponseSchema } from "../../features/organizations/public/organizationListResponseSchema.js"
import { organizationMeListResponseSchema } from "../../features/organizations/public/organizationMeListResponseSchema.js"
import { organizationMeSwitchResponseSchema } from "../../features/organizations/public/organizationMeSwitchResponseSchema.js"
import { organizationResourceIdSchema } from "../../features/organizations/public/organizationResourceIdSchema.js"
import { realmResponseSchema } from "../../features/realms/public/realmResponseSchema.js"
import { sessionBrowserRequest } from "../../features/sessions/client/sessionBrowserRequest.js"
import { sessionSchema } from "../../features/sessions/public/sessionSchema.js"
import { userCurrentResponseSchema } from "../../features/users/public/userCurrentResponseSchema.js"
import { resultCreate } from "../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../platform/errors/resultErrorCodedCreate.js"
import { httpApiClientRequest } from "../../platform/http/httpApiClientRequest.js"
import { listPageSizeMax } from "../../platform/http/listPageSizeMax.js"
import { organizationBrandingIconUrlSelect } from "./organizationBrandingIconUrlSelect.js"
import type { ProductionApiContextValue } from "./productionApiContextValue.js"
import { productionApiFetch } from "./productionApiFetch.js"
import { productionBootstrapApiContextCreate } from "./productionBootstrapApiContextCreate.js"
import { productionBootstrapHandoff } from "./productionBootstrapHandoff.js"
import type { ProductionContextOption } from "./productionContextOption.js"
import { productionDiscoveryPrime } from "./productionDiscoveryPrime.js"
import { productionOrganizationOptionUpdate } from "./productionOrganizationOptionUpdate.js"
import { productionPageMemory } from "./productionPageMemory.js"
import type { ProductionRouteGuardContext } from "./productionRouteGuardContext.js"
import type { ProductionSessionContextValue } from "./productionSessionContextValue.js"
import { productionShellAccessResolve } from "./productionShellAccessResolve.js"

const sessionCurrentResponseSchema = v.strictObject({ session: sessionSchema })

export async function productionApplicationContextsCreate(): Promise<{
  readonly api: ProductionApiContextValue
  readonly session: ProductionSessionContextValue
}> {
  const discovery = await productionJsonGet(
    "/organization-discovery",
    organizationDiscoveryResponseSchema,
    "productionOrganizationDiscoveryGet",
  )
  if (discovery === undefined || !discovery.found) return productionAnonymousContextsCreate()

  const realmId = discovery.organization.realmId
  // Share this discovery with the shell and admin states so they do not repeat `/organization-discovery`.
  productionDiscoveryPrime({
    baseUrl: new URL(window.location.href).origin,
    discovery,
    domain: new URL(window.location.href).hostname,
  })
  const current = await productionJsonGet(
    `/realms/${encodeURIComponent(realmId)}/sessions/current`,
    sessionCurrentResponseSchema,
    "productionSessionCurrentGet",
  )
  if (current === undefined) {
    return productionContextsCreate({
      api: { content: "ready", retry: () => undefined },
      session: productionAnonymousSessionCreate(realmId, discovery.organization.id, discovery.organization.name),
    })
  }

  const session = current.session
  // Independent reads start together. The tenant list is the only one that needs the user's
  // capabilities, so it waits for `/me` alone instead of blocking on memberships or the realm read.
  const userRequest =
    session.subjectType === "user"
      ? productionJsonResultGet(
          `/realms/${encodeURIComponent(realmId)}/me`,
          userCurrentResponseSchema,
          "productionUserMeGet",
          { cache: "no-store" },
        )
      : Promise.resolve(undefined)
  const membershipsRequest =
    session.subjectType === "user"
      ? productionJsonGet(
          `/realms/${encodeURIComponent(realmId)}/me/organizations`,
          organizationMeListResponseSchema,
          "productionOrganizationMeList",
        )
      : Promise.resolve(undefined)
  const realmRequest = productionJsonGet(
    `/realms/${encodeURIComponent(realmId)}`,
    realmResponseSchema,
    "productionRealmGet",
  )
  // Realm administrators may switch into any active organization, not just their memberships.
  // Bootstrap sessions carry no memberships, so they read the same tenant list: without it the
  // organization list has no slugs and every `/orgs/{slug}` URL (and `/admin/*` redirect) breaks.
  const allOrganizationsRequest = userRequest.then((userLoad) => {
    const loadedUser = userLoad?.success === true ? userLoad.data : undefined
    const realmAdministratorSession =
      session.subjectType === "bootstrap_admin" ||
      (session.subjectType === "user" && loadedUser?.capabilities?.realmAdministrator === true)
    return realmAdministratorSession ? productionOrganizationTenantListGet(realmId) : undefined
  })
  const [userLoad, memberships, realm, allOrganizations] = await Promise.all([
    userRequest,
    membershipsRequest,
    // A 403 on the realm read (org admins are not realm admins) must not break org pages: fall back to
    // the realm id as the label. `productionJsonGet` already swallows failures into `undefined`.
    realmRequest,
    allOrganizationsRequest,
  ])
  const user = userLoad?.success === true ? userLoad.data : undefined
  // A 401 is the session guard's concern; any other failed read of the signed-in user is a page-wide load error.
  const userFailure = userLoad?.success === false && userLoad.statusCode !== 401 ? userLoad : undefined
  const organizations = (
    allOrganizations?.items.map((item) => ({
      id: item.id,
      imageUrl: undefined,
      label: item.name,
      slug: item.slug,
    })) ??
    memberships?.items.map((item) => ({
      id: item.organization.id,
      imageUrl: organizationBrandingIconUrlSelect(item.branding),
      label: item.organization.name,
      slug: item.organization.slug,
    })) ?? [{ id: discovery.organization.id, imageUrl: undefined, label: discovery.organization.name, slug: undefined }]
  ).filter((item, index, items) => items.findIndex((other) => other.id === item.id) === index)
  const selectedOrganization =
    organizations.find((item) => item.id === session.organizationId) ??
    organizations.find((item) => item.id === discovery.organization.id) ??
    organizations[0]

  const organization = createSignalObject<ProductionRouteGuardContext["organization"]>(
    selectedOrganization === undefined ? "missing" : { organizationId: selectedOrganization.id, status: "available" },
  )
  // The shell list is read through this signal so an in-app rename can update the label and slug without a reload.
  const organizationList = createSignalObject<readonly ProductionContextOption[]>(organizations)
  const organizationSwitchPending = createSignalObject(false)
  let organizationSwitchGeneration = 0
  const organizationSelect = async (organizationId: string) => {
    const selected = v.safeParse(organizationResourceIdSchema, organizationId)
    if (!selected.success)
      return resultErrorCodedCreate(
        "productionOrganizationSelect",
        "The organization selection is invalid.",
        "organizations.invalid",
      )
    if (!organizationList.get().some((item) => item.id === selected.output))
      return resultErrorCodedCreate(
        "productionOrganizationSelect",
        "The organization is not available in this realm.",
        "organizations.not-found",
      )
    if (organizationSwitchPending.get())
      return resultErrorCodedCreate(
        "productionOrganizationSelect",
        "An organization switch is already in progress.",
        "organizations.pending",
      )
    const currentOrganization = organization.get()
    if (typeof currentOrganization === "object" && currentOrganization.organizationId === selected.output) {
      return resultCreate(undefined)
    }

    const generation = ++organizationSwitchGeneration
    organizationSwitchPending.set(true)
    const result = await sessionBrowserRequest({
      baseUrl: window.location.origin,
      init: { body: JSON.stringify({ organizationId: selected.output }), method: "POST" },
      op: "productionOrganizationSelect",
      path: `/realms/${encodeURIComponent(realmId)}/me/organizations/switch`,
      realmId,
      schema: organizationMeSwitchResponseSchema,
    })
    if (generation !== organizationSwitchGeneration) return resultCreate(undefined)
    organizationSwitchPending.set(false)
    if (!result.success) return result
    if (
      result.data.activeOrganizationId !== selected.output ||
      result.data.context.organizationId !== selected.output ||
      result.data.context.realmId !== realmId ||
      result.data.context.actorId !== (session.userId ?? session.subjectId) ||
      (result.data.context.actor.realmId !== undefined && result.data.context.actor.realmId !== realmId) ||
      result.data.organization.id !== selected.output ||
      result.data.organization.realmId !== realmId
    )
      return resultErrorCodedCreate(
        "productionOrganizationSelect",
        "The organization switch response is invalid.",
        "platform.invalid-response",
      )
    organization.set({ organizationId: selected.output, status: "available" })
    return resultCreate(undefined)
  }

  // The URL slug wins over the session: resolve the selected org from the path and keep the
  // server session in sync through the existing switch endpoint. Unknown slugs never fall back
  // to another org; guards then render the inaccessible panel.
  const urlOrganizationSlug = productionUrlOrganizationSlugGet(new URL(window.location.href).pathname)
  if (urlOrganizationSlug !== undefined) {
    const urlOrganization = organizations.find((item) => item.slug === urlOrganizationSlug)
    if (urlOrganization === undefined) {
      organization.set("missing")
    } else {
      const current = organization.get()
      if (typeof current !== "object" || current.organizationId !== urlOrganization.id) {
        const switched = await organizationSelect(urlOrganization.id)
        if (!switched.success) organization.set("missing")
      }
    }
  }

  // The first page reads of this load reuse what the bootstrap just resolved instead of requesting it again.
  // It is primed after the URL organization switch, so the switch cannot leave the handed-off session stale.
  productionBootstrapHandoff.prime({
    realmId,
    userId: session.userId ?? session.subjectId,
    values: { memberships, session: current, user },
  })

  // Page snapshots are kept per realm and subject; the bootstrap subject is the only one this document may show.
  productionPageMemory.scopeSet({ realmId, subjectId: session.userId ?? session.subjectId })

  const membershipsByOrganization = new Map(
    (memberships?.items ?? []).map((item) => [item.organization.id, [...item.membership.roles]] as const),
  )
  const accessFor = (organizationId: string | undefined) =>
    productionShellAccessResolve({
      capabilities: user?.capabilities,
      organizationRoles: organizationId === undefined ? [] : (membershipsByOrganization.get(organizationId) ?? []),
      subjectType:
        session.subjectType === "user" || session.subjectType === "bootstrap_admin" ? session.subjectType : undefined,
    })

  return productionContextsCreate({
    api: productionBootstrapApiContextCreate(userFailure, () => window.location.reload()),
    session: {
      actorLabel: user?.user.profile.displayName ?? user?.user.email ?? "Administrator",
      actorPictureUrl: user?.user.profile.picture?.url,
      guard: {
        get access() {
          const current = organization.get()
          return accessFor(typeof current === "object" ? current.organizationId : undefined)
        },
        authentication: { status: "authenticated", userId: session.userId ?? session.subjectId },
        get organization() {
          return organization.get()
        },
        get organizationResolutionFailed() {
          return (
            organization.get() === "missing" &&
            session.subjectType === "user" &&
            (user?.capabilities?.realmAdministrator === true
              ? allOrganizations === undefined
              : memberships === undefined)
          )
        },
        permission: session.subjectType === "user" ? "granted" : realm === undefined ? "denied" : "granted",
        realm: { realmId, status: "available" },
      },
      impersonation:
        session.impersonated === true
          ? {
              actorLabel: session.impersonatorId ?? session.subjectId,
              subjectLabel: session.userId ?? session.subjectId,
            }
          : null,
      get organizations() {
        return organizationList.get()
      },
      organizationOptionUpdate: (updated) => {
        organizationList.set(productionOrganizationOptionUpdate(organizationList.get(), updated))
      },
      organizationSelect,
      organizationSwitchPending: organizationSwitchPending.get,
      realms: [{ id: realmId, label: realm?.realm.name ?? realmId }],
    },
  })
}

// The tenant list is paged; the slug lookup for `/orgs/{slug}` URLs and the organization switcher need every
// organization, so later pages are followed (bounded, so a runaway token chain cannot loop forever).
const productionOrganizationTenantListPageMax = 50

async function productionOrganizationTenantListGet(realmId: string) {
  const path = `/realms/${encodeURIComponent(realmId)}/organizations`
  const first = await productionJsonGet(path, organizationListResponseSchema, "productionOrganizationTenantList")
  if (first === undefined) return undefined
  const items = [...first.items]
  let pageToken = first.nextPageToken
  for (let page = 1; pageToken !== undefined && page < productionOrganizationTenantListPageMax; page += 1) {
    const next = await productionJsonGet(
      `${path}?pageSize=${listPageSizeMax}&pageToken=${encodeURIComponent(pageToken)}`,
      organizationListResponseSchema,
      "productionOrganizationTenantList",
    )
    if (next === undefined) break
    items.push(...next.items)
    pageToken = next.nextPageToken
  }
  return { ...first, items }
}

async function productionJsonGet<T>(
  path: string,
  schema: v.GenericSchema<T>,
  op: string,
  options: Pick<RequestInit, "cache"> = {},
): Promise<T | undefined> {
  const result = await productionJsonResultGet(path, schema, op, options)
  return result.success ? result.data : undefined
}

/** The Result of a bootstrap GET, for the reads whose failure the route must show. */
function productionJsonResultGet<T>(
  path: string,
  schema: v.GenericSchema<T>,
  op: string,
  options: Pick<RequestInit, "cache"> = {},
): Promise<Result<T>> {
  return httpApiClientRequest({
    baseUrl: new URL(window.location.href).origin,
    fetch: productionApiFetch,
    init: { ...options, credentials: "include", method: "GET" },
    op,
    path,
    schema,
  })
}

function productionAnonymousContextsCreate() {
  return productionContextsCreate({
    api: { content: "ready", retry: () => undefined },
    session: {
      actorLabel: "",
      guard: {
        access: { organizationRoles: [], realmAdministrator: false },
        authentication: "anonymous",
        organization: "missing",
        permission: "not-required",
        realm: "missing",
      },
      impersonation: null,
      organizations: [],
      organizationSelect: async () => resultCreate(undefined),
      organizationSwitchPending: () => false,
      realms: [],
    },
  })
}

function productionAnonymousSessionCreate(realmId: string, organizationId: string, organizationName: string) {
  return {
    actorLabel: "",
    guard: {
      access: { organizationRoles: [], realmAdministrator: false },
      authentication: "anonymous" as const,
      organization: { organizationId, status: "available" as const },
      permission: "not-required" as const,
      realm: { realmId, status: "available" as const },
    },
    impersonation: null,
    organizations: [{ id: organizationId, label: organizationName }],
    organizationSelect: async () => resultCreate(undefined),
    organizationSwitchPending: () => false,
    realms: [{ id: realmId, label: realmId }],
  } satisfies ProductionSessionContextValue
}

function productionUrlOrganizationSlugGet(pathname: string): string | undefined {
  const segments = pathname.split("/").filter(Boolean)
  if (segments[0] !== "orgs" || segments.length < 2) return undefined
  return segments[1]
}

function productionContextsCreate(options: {
  readonly api: ProductionApiContextValue
  readonly session: ProductionSessionContextValue
}) {
  return options
}
