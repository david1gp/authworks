import type { Next } from "hono"
import { Hono } from "hono"
import * as v from "valibot"
import type { Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"
import { httpResultResponseCreate } from "../../../platform/http/httpResultResponseCreate.js"
import { listQueryFromSearchParams } from "../../../platform/http/listQueryFromSearchParams.js"
import type { Secret } from "../../../platform/secrets/Secret.js"
import { secretMatches } from "../../../platform/secrets/secretMatches.js"
import type { StorageDatabase } from "../../../platform/storage/storageDatabaseOpen.js"
import type { AuthorizationActorContext } from "../../authorization/public/authorizationActorContextSchema.js"
import { authorizationPermissionDefinitions } from "../../authorization/public/authorizationPermissionDefinitions.js"
import type { AuthorizationPermission } from "../../authorization/public/authorizationPermissionSchema.js"
import { realmBootstrapAdminAuthenticate } from "../../realms/actions/realmBootstrapAdminAuthenticate.js"
import { realmTenantContextResolve } from "../../realms/actions/realmTenantContextResolve.js"
import type { RealmSystemContext } from "../../realms/domain/realmSystemContext.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import type { RealmTenantContext } from "../../realms/domain/realmTenantContext.js"
import type { Session } from "../../sessions/public/sessionSchema.js"
import { sessionProtectedMiddlewareCreate } from "../../sessions/server/sessionProtectedMiddlewareCreate.js"
import { projectAccessCheck } from "../actions/projectAccessCheck.js"
import { projectApplicationCreate } from "../actions/projectApplicationCreate.js"
import { projectApplicationDelete } from "../actions/projectApplicationDelete.js"
import { projectApplicationGet } from "../actions/projectApplicationGet.js"
import { projectApplicationLifecycleSet } from "../actions/projectApplicationLifecycleSet.js"
import { projectApplicationList } from "../actions/projectApplicationList.js"
import { projectApplicationUpdate } from "../actions/projectApplicationUpdate.js"
import { projectCreate } from "../actions/projectCreate.js"
import { projectDelete } from "../actions/projectDelete.js"
import { projectGet } from "../actions/projectGet.js"
import { projectGrantCreate } from "../actions/projectGrantCreate.js"
import { projectGrantDelete } from "../actions/projectGrantDelete.js"
import { projectGrantLifecycleSet } from "../actions/projectGrantLifecycleSet.js"
import { projectGrantList } from "../actions/projectGrantList.js"
import { projectGrantUpdate } from "../actions/projectGrantUpdate.js"
import { projectLifecycleSet } from "../actions/projectLifecycleSet.js"
import { projectList } from "../actions/projectList.js"
import { projectRoleCreate } from "../actions/projectRoleCreate.js"
import { projectRoleDelete } from "../actions/projectRoleDelete.js"
import { projectRoleList } from "../actions/projectRoleList.js"
import { projectRoleListMany } from "../actions/projectRoleListMany.js"
import { projectRoleUpdate } from "../actions/projectRoleUpdate.js"
import { projectUpdate } from "../actions/projectUpdate.js"
import { projectUserAssignmentCreate } from "../actions/projectUserAssignmentCreate.js"
import { projectUserAssignmentList } from "../actions/projectUserAssignmentList.js"
import { projectUserAssignmentRemove } from "../actions/projectUserAssignmentRemove.js"
import { projectUserAssignmentUpdate } from "../actions/projectUserAssignmentUpdate.js"
import { projectApplicationCreateRequestSchema } from "../public/projectApplicationCreateRequestSchema.js"
import { projectApplicationLifecycleRequestSchema } from "../public/projectApplicationLifecycleRequestSchema.js"
import { projectApplicationUpdateRequestSchema } from "../public/projectApplicationUpdateRequestSchema.js"
import { projectCreateRequestSchema } from "../public/projectCreateRequestSchema.js"
import { projectGrantCreateRequestSchema } from "../public/projectGrantCreateRequestSchema.js"
import { projectGrantLifecycleRequestSchema } from "../public/projectGrantLifecycleRequestSchema.js"
import { projectGrantUpdateRequestSchema } from "../public/projectGrantUpdateRequestSchema.js"
import { projectLifecycleRequestSchema } from "../public/projectLifecycleRequestSchema.js"
import { projectListQuerySchema } from "../public/projectListQuerySchema.js"
import { projectRoleCreateRequestSchema } from "../public/projectRoleCreateRequestSchema.js"
import { projectRoleListManyQuerySchema } from "../public/projectRoleListManyQuerySchema.js"
import { projectRoleUpdateRequestSchema } from "../public/projectRoleUpdateRequestSchema.js"
import { projectUpdateRequestSchema } from "../public/projectUpdateRequestSchema.js"
import { projectUserAssignmentCreateRequestSchema } from "../public/projectUserAssignmentCreateRequestSchema.js"
import { projectUserAssignmentUpdateRequestSchema } from "../public/projectUserAssignmentUpdateRequestSchema.js"

type ProjectServerAppCreateOptions = {
  readonly database: StorageDatabase
  readonly publicOrigin?: string
  readonly systemSecret?: Secret | string
}

type ProjectServerEnv = {
  Variables: {
    authorizationActor: AuthorizationActorContext
    cookieAuthenticated: boolean
    session: Session
  }
}

type ProjectRequestContext = RealmSystemContext | RealmTenantContext
type ProjectRouteContext = {
  get: (key: "authorizationActor") => AuthorizationActorContext
  req: { header: (name: string) => string | undefined; param: (name: string) => string | undefined; url: string }
}
type ProjectAuthenticator = (
  context: ProjectRouteContext,
  permission: AuthorizationPermission,
) => Result<ProjectRequestContext>

export function projectServerAppCreate(options: ProjectServerAppCreateOptions) {
  const app = new Hono<ProjectServerEnv>() as Hono<ProjectServerEnv> & { projectDatabase?: StorageDatabase }
  app.projectDatabase = options.database
  projectRoutesRegister(app, "/system/realms/:realmId", (context) =>
    projectSystemAuthenticate(context.req.header("authorization"), options.systemSecret),
  )
  const tenantApp = new Hono<ProjectServerEnv>() as Hono<ProjectServerEnv> & { projectDatabase?: StorageDatabase }
  tenantApp.projectDatabase = options.database
  const tenantMiddleware = sessionProtectedMiddlewareCreate({
    database: options.database,
    fallback: (context, next) => projectBootstrapFallback(options.database, context, next),
    publicOrigin: options.publicOrigin,
  })
  tenantApp.use("/projects/*", tenantMiddleware)
  projectRoutesRegister(tenantApp, "", (context, permission) =>
    projectTenantAuthenticate(context, options.database, permission),
  )
  app.route("/realms/:realmId", tenantApp)
  return app
}

function projectRoutesRegister(app: Hono<ProjectServerEnv>, prefix: string, authenticate: ProjectAuthenticator) {
  app.get(`${prefix}/projects`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const searchParams = new URL(context.req.url).searchParams
    const query = listQueryFromSearchParams(searchParams)
    if (!query.success) return projectErrorResponseCreate(context, query)
    const filter = v.safeParse(projectListQuerySchema, {
      ...query.data,
      ...(searchParams.get("organizationId") === null ? {} : { organizationId: searchParams.get("organizationId") }),
      ...(searchParams.get("grantedToOrganizationId") === null
        ? {}
        : { grantedToOrganizationId: searchParams.get("grantedToOrganizationId") }),
      ...(searchParams.get("status") === null ? {} : { status: searchParams.get("status") }),
      ...(searchParams.get("include") === null ? {} : { include: searchParams.get("include") }),
    })
    if (!filter.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project filter is invalid.",
        op: "projectList",
      })
    return projectResultResponseCreate(
      context,
      projectList({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        query: filter.output,
        realmId: projectParamGet(context, "realmId"),
        ...(filter.output.organizationId === undefined ? {} : { organizationId: filter.output.organizationId }),
        ...(filter.output.grantedToOrganizationId === undefined
          ? {}
          : { grantedToOrganizationId: filter.output.grantedToOrganizationId }),
      }),
    )
  })

  app.post(`${prefix}/projects`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectCreate)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectCreateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project request is invalid.",
        op: "projectCreate",
      })
    return projectResultResponseCreate(
      context,
      projectCreate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
      }),
      201,
    )
  })

  // Registered before `/projects/:projectId` so `roles` is not captured as a project id.
  app.get(`${prefix}/projects/roles`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRoleRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const searchParams = new URL(context.req.url).searchParams
    const query = listQueryFromSearchParams(searchParams)
    if (!query.success) return projectErrorResponseCreate(context, query)
    const projectIds = v.safeParse(projectRoleListManyQuerySchema, (searchParams.get("projectIds") ?? "").split(","))
    if (!projectIds.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project role list request is invalid.",
        op: "projectRoleListMany",
      })
    return projectResultResponseCreate(
      context,
      projectRoleListMany({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        projectIds: projectIds.output,
        query: query.data,
        realmId: projectParamGet(context, "realmId"),
      }),
    )
  })
  app.get(`${prefix}/projects/:projectId`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const result = projectGet({
      context: authenticated.data,
      database: projectDatabaseGet(app),
      realmId: projectParamGet(context, "realmId"),
      projectId: projectParamGet(context, "projectId"),
    })
    return projectResultResponseCreate(
      context,
      result,
      200,
      result.success ? new Date(result.data.project.updatedAt) : undefined,
    )
  })

  app.patch(`${prefix}/projects/:projectId`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectUpdateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project update is invalid.",
        op: "projectUpdate",
      })
    return projectResultResponseCreate(
      context,
      projectUpdate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })

  app.post(`${prefix}/projects/:projectId/lifecycle`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectLifecycleRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project lifecycle request is invalid.",
        op: "projectLifecycleSet",
      })
    return projectResultResponseCreate(
      context,
      projectLifecycleSet({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })

  app.delete(`${prefix}/projects/:projectId`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectDelete)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    return projectResultResponseCreate(
      context,
      projectDelete({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })

  projectApplicationRoutesRegister(app, prefix, authenticate)
  projectRoleRoutesRegister(app, prefix, authenticate)
  projectUserAssignmentRoutesRegister(app, prefix, authenticate)
  projectGrantRoutesRegister(app, prefix, authenticate)
}

function projectApplicationRoutesRegister(
  app: Hono<ProjectServerEnv>,
  prefix: string,
  authenticate: ProjectAuthenticator,
) {
  app.get(`${prefix}/projects/:projectId/applications`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectAppRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const query = listQueryFromSearchParams(new URL(context.req.url).searchParams)
    if (!query.success) return projectErrorResponseCreate(context, query)
    return projectResultResponseCreate(
      context,
      projectApplicationList({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
        query: query.data,
      }),
    )
  })
  app.post(`${prefix}/projects/:projectId/applications`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectAppWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectApplicationCreateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The application request is invalid.",
        op: "projectApplicationCreate",
      })
    return projectResultResponseCreate(
      context,
      projectApplicationCreate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
      201,
    )
  })
  app.get(`${prefix}/projects/:projectId/applications/:applicationId`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectAppRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const result = projectApplicationGet({
      applicationId: projectParamGet(context, "applicationId"),
      context: authenticated.data,
      database: projectDatabaseGet(app),
      realmId: projectParamGet(context, "realmId"),
      projectId: projectParamGet(context, "projectId"),
    })
    return projectResultResponseCreate(
      context,
      result,
      200,
      result.success ? new Date(result.data.application.updatedAt) : undefined,
    )
  })
  app.patch(`${prefix}/projects/:projectId/applications/:applicationId`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectAppWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectApplicationUpdateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The application update is invalid.",
        op: "projectApplicationUpdate",
      })
    return projectResultResponseCreate(
      context,
      projectApplicationUpdate({
        applicationId: projectParamGet(context, "applicationId"),
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })
  app.post(`${prefix}/projects/:projectId/applications/:applicationId/lifecycle`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectAppWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectApplicationLifecycleRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The application lifecycle request is invalid.",
        op: "projectApplicationLifecycleSet",
      })
    return projectResultResponseCreate(
      context,
      projectApplicationLifecycleSet({
        applicationId: projectParamGet(context, "applicationId"),
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })
  app.delete(`${prefix}/projects/:projectId/applications/:applicationId`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectAppDelete)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    return projectResultResponseCreate(
      context,
      projectApplicationDelete({
        applicationId: projectParamGet(context, "applicationId"),
        context: authenticated.data,
        database: projectDatabaseGet(app),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })
}

function projectRoleRoutesRegister(app: Hono<ProjectServerEnv>, prefix: string, authenticate: ProjectAuthenticator) {
  app.get(`${prefix}/projects/:projectId/roles`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRoleRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const query = listQueryFromSearchParams(new URL(context.req.url).searchParams)
    if (!query.success) return projectErrorResponseCreate(context, query)
    return projectResultResponseCreate(
      context,
      projectRoleList({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
        query: query.data,
      }),
    )
  })
  app.post(`${prefix}/projects/:projectId/roles`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRoleWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectRoleCreateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project role request is invalid.",
        op: "projectRoleCreate",
      })
    return projectResultResponseCreate(
      context,
      projectRoleCreate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
      201,
    )
  })
  app.patch(`${prefix}/projects/:projectId/roles/:roleId`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRoleWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectRoleUpdateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project role update is invalid.",
        op: "projectRoleUpdate",
      })
    return projectResultResponseCreate(
      context,
      projectRoleUpdate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
        roleId: projectParamGet(context, "roleId"),
      }),
    )
  })
  app.delete(`${prefix}/projects/:projectId/roles/:roleId`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRoleWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    return projectResultResponseCreate(
      context,
      projectRoleDelete({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
        roleId: projectParamGet(context, "roleId"),
      }),
    )
  })
}

function projectGrantRoutesRegister(app: Hono<ProjectServerEnv>, prefix: string, authenticate: ProjectAuthenticator) {
  app.get(`${prefix}/projects/:projectId/grants`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectGrantRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const query = listQueryFromSearchParams(new URL(context.req.url).searchParams)
    if (!query.success) return projectErrorResponseCreate(context, query)
    return projectResultResponseCreate(
      context,
      projectGrantList({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
        query: query.data,
      }),
    )
  })
  app.post(`${prefix}/projects/:projectId/grants`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectGrantCreate)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectGrantCreateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project grant request is invalid.",
        op: "projectGrantCreate",
      })
    return projectResultResponseCreate(
      context,
      projectGrantCreate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
      201,
    )
  })
  app.patch(`${prefix}/projects/:projectId/grants/:grantId`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectGrantWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectGrantUpdateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project grant update is invalid.",
        op: "projectGrantUpdate",
      })
    return projectResultResponseCreate(
      context,
      projectGrantUpdate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        grantId: projectParamGet(context, "grantId"),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })
  app.post(`${prefix}/projects/:projectId/grants/:grantId/lifecycle`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectGrantWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectGrantLifecycleRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project grant lifecycle request is invalid.",
        op: "projectGrantLifecycleSet",
      })
    return projectResultResponseCreate(
      context,
      projectGrantLifecycleSet({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        grantId: projectParamGet(context, "grantId"),
        input: input.output,
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })
  app.delete(`${prefix}/projects/:projectId/grants/:grantId`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectGrantDelete)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    return projectResultResponseCreate(
      context,
      projectGrantDelete({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        grantId: projectParamGet(context, "grantId"),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })
  app.get(`${prefix}/projects/:projectId/access`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectRead)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    return projectResultResponseCreate(
      context,
      projectAccessCheck({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        realmId: projectParamGet(context, "realmId"),
        projectId: projectParamGet(context, "projectId"),
      }),
    )
  })
}

function projectUserAssignmentRoutesRegister(
  app: Hono<ProjectServerEnv>,
  prefix: string,
  authenticate: ProjectAuthenticator,
) {
  app.get(`${prefix}/projects/:projectId/assignments`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const query = listQueryFromSearchParams(new URL(context.req.url).searchParams)
    if (!query.success) return projectErrorResponseCreate(context, query)
    return projectResultResponseCreate(
      context,
      projectUserAssignmentList({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        projectId: projectParamGet(context, "projectId"),
        query: query.data,
        realmId: projectParamGet(context, "realmId"),
      }),
    )
  })
  app.post(`${prefix}/projects/:projectId/assignments`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectUserAssignmentCreateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project user assignment request is invalid.",
        op: "projectUserAssignmentCreate",
      })
    return projectResultResponseCreate(
      context,
      projectUserAssignmentCreate({
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        projectId: projectParamGet(context, "projectId"),
        realmId: projectParamGet(context, "realmId"),
      }),
      201,
    )
  })
  app.patch(`${prefix}/projects/:projectId/assignments/:assignmentId`, async (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    const body = await projectRequestJsonRead(context)
    if (!body.success) return projectErrorResponseCreate(context, body)
    const input = v.safeParse(projectUserAssignmentUpdateRequestSchema, body.data)
    if (!input.success)
      return projectErrorResponseCreate(context, {
        errorMessage: "The project user assignment update is invalid.",
        op: "projectUserAssignmentUpdate",
      })
    return projectResultResponseCreate(
      context,
      projectUserAssignmentUpdate({
        assignmentId: projectParamGet(context, "assignmentId"),
        context: authenticated.data,
        database: projectDatabaseGet(app),
        input: input.output,
        projectId: projectParamGet(context, "projectId"),
        realmId: projectParamGet(context, "realmId"),
      }),
    )
  })
  app.delete(`${prefix}/projects/:projectId/assignments/:assignmentId`, (context) => {
    const authenticated = authenticate(context, authorizationPermissionDefinitions.projectWrite)
    if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
    return projectResultResponseCreate(
      context,
      projectUserAssignmentRemove({
        assignmentId: projectParamGet(context, "assignmentId"),
        context: authenticated.data,
        database: projectDatabaseGet(app),
        projectId: projectParamGet(context, "projectId"),
        realmId: projectParamGet(context, "realmId"),
      }),
    )
  })
}

function projectDatabaseGet(_app: Hono<ProjectServerEnv>): StorageDatabase {
  return (_app as Hono<ProjectServerEnv> & { projectDatabase?: StorageDatabase }).projectDatabase as StorageDatabase
}

function projectParamGet(context: { req: { param: (name: string) => string | undefined } }, name: string): string {
  return context.req.param(name) ?? ""
}

function projectSystemAuthenticate(authorization: string | undefined, configuredSecret: Secret | string | undefined) {
  const token = projectBearerTokenGet(authorization)
  if (configuredSecret === undefined || token === null || !secretMatches(token, configuredSecret))
    return resultErrorCodedCreate(
      "projectSystemAuthorization",
      "System authorization is required.",
      "projects.unauthorized",
    )
  return resultCreate(realmSystemContextCreate())
}

function projectTenantAuthenticate(
  context: ProjectRouteContext,
  database: StorageDatabase,
  _permission: AuthorizationPermission,
) {
  // The route gate only establishes an authenticated tenant context. The required
  // permission is enforced per project by the action layer so organization members,
  // granted organizations, and assigned users keep the read access they hold.
  const host = context.req.header("host") ?? new URL(context.req.url).hostname
  const tenant = realmTenantContextResolve({ database, host })
  if (!tenant.success) return tenant
  if (tenant.data.realmId !== projectParamGet(context, "realmId"))
    return resultErrorCodedCreate(
      "projectTenantAuthenticate",
      "The project is not available in this tenant context.",
      "projects.tenant-mismatch",
    )
  const actor = context.get("authorizationActor")
  if (actor.realmId !== projectParamGet(context, "realmId"))
    return resultErrorCodedCreate(
      "projectTenantAuthenticate",
      "The project is not available in this tenant context.",
      "projects.tenant-mismatch",
    )
  if (actor.kind !== "user" && actor.kind !== "bootstrap_admin")
    return resultErrorCodedCreate(
      "projectTenantAuthenticate",
      "The actor is not authorized for this project.",
      "projects.forbidden",
    )
  return resultCreate({
    actor,
    actorId: actor.actorId,
    kind: "tenant" as const,
    realmId: projectParamGet(context, "realmId"),
  })
}

function projectBootstrapFallback(
  database: StorageDatabase,
  context: {
    readonly json: (body: unknown, status?: number) => Response
    readonly req: { header: (name: string) => string | undefined; url: string }
    readonly set: (
      key: "authorizationActor" | "cookieAuthenticated",
      value: AuthorizationActorContext | boolean,
    ) => void
  },
  next: Next,
) {
  const host = context.req.header("host") ?? new URL(context.req.url).hostname
  const tenant = realmTenantContextResolve({ database, host })
  if (!tenant.success) return projectErrorResponseCreate(context, tenant)
  const authenticated = realmBootstrapAdminAuthenticate({
    context: tenant.data,
    database,
    secret: projectBearerTokenGet(context.req.header("authorization")) ?? "",
  })
  if (!authenticated.success) return projectErrorResponseCreate(context, authenticated)
  context.set("authorizationActor", authenticated.data.actor)
  context.set("cookieAuthenticated", false)
  return next()
}

function projectBearerTokenGet(authorization: string | undefined): string | null {
  if (authorization === undefined) return null
  const match = /^Bearer (.+)$/.exec(authorization)
  return match?.[1] ?? null
}

function projectErrorResponseCreate(
  context: {
    json: (body: unknown, status?: number) => Response
    req: { header: (name: string) => string | undefined }
  },
  result: { errorMessage: string; op: string; code?: string; success?: false },
) {
  const coded =
    result.code === undefined ? resultErrorCodedCreate(result.op, result.errorMessage, "projects.invalid") : result
  return httpResultResponseCreate(context, coded as Result<never>)
}

function projectResultResponseCreate<T>(
  context: {
    json: (body: unknown, status?: number) => Response
    req: { header: (name: string) => string | undefined }
  },
  result: Result<T>,
  status = 200,
  lastModified?: Date,
) {
  return httpResultResponseCreate(context, result, status, lastModified)
}

async function projectRequestJsonRead(context: { req: { json: <T>() => Promise<T> } }) {
  try {
    return { data: await context.req.json<unknown>(), success: true as const }
  } catch (_error) {
    return resultErrorCodedCreate("projectRequestJsonRead", "The request body is invalid.", "projects.request-invalid")
  }
}
