import { expect, test } from "bun:test"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { OrganizationService, ProjectService, UserService } from "@adaptive-ds/zitadel-cli/v2"
import { createConnectRouter } from "@connectrpc/connect"
import { universalServerRequestFromFetch, universalServerResponseToFetch } from "@connectrpc/connect/protocol"
import { buildApplication, run } from "@stricli/core"
import { zitadelMigrationCliCommands } from "./zitadelMigrationCliCommands.js"

const zitadelToken = "secret-zitadel-token"
const authworksToken = "secret-authworks-token"
const userId = "01900000-0000-7000-8000-000000000001"
const projectId = "01900000-0000-7000-8000-000000000002"
const realmId = "01900000-0000-7000-8000-000000000003"

const sourceRpc = createConnectRouter()
sourceRpc.service(OrganizationService, {
  listOrganizations: () => ({ details: { totalResult: 1n }, result: [{ id: "org", name: "Org" }] }),
})
sourceRpc.service(ProjectService, {
  listProjects: () => ({
    // A total above the returned rows and a repeated row, as ZITADEL answers for granted and hidden projects.
    pagination: { totalResult: 3n },
    projects: [
      { projectId: "source-project", name: "App", state: 1 },
      { projectId: "source-project", name: "App", state: 1, grantedOrganizationId: "other-org" },
    ],
  }),
})
sourceRpc.service(UserService, {
  listUsers: () => ({
    details: { totalResult: 1n },
    result: [
      {
        userId,
        username: "person@source.example.com",
        type: { case: "human", value: { email: { email: "person@source.example.com" } } },
      },
    ],
  }),
})

test("the command reads both systems over HTTP, previews, and prints no secret or full email", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-project-roles-cli-"))
  const writes: string[] = []
  const source = Bun.serve({
    port: 0,
    fetch: async (request) => {
      const path = new URL(request.url).pathname
      const rpc = sourceRpc.handlers.find((handler) => handler.requestPath === path)
      if (rpc) return universalServerResponseToFetch(await rpc(universalServerRequestFromFetch(request, {})))
      if (path.endsWith("/users/grants/_search"))
        return Response.json({
          details: { totalResult: "1" },
          result: [
            {
              id: "grant",
              orgId: "org",
              projectId: "source-project",
              userId,
              roleKeys: ["viewer"],
              state: "USER_GRANT_STATE_ACTIVE",
            },
          ],
        })
      return new Response("not found", { status: 404 })
    },
  })
  const target = Bun.serve({
    port: 0,
    fetch: (request) => {
      const path = new URL(request.url).pathname
      if (request.method !== "GET") writes.push(path)
      expect(request.headers.get("authorization")).toBe(`Bearer ${authworksToken}`)
      // An error response that echoes the token must not reach the output.
      return Response.json(
        {
          error: {
            code: "authorization.forbidden",
            message: `Refused ${authworksToken}`,
            op: "test",
            status: 403,
            requestId: "request",
            retryable: false,
          },
        },
        { status: 403 },
      )
    },
  })
  const output: string[] = []
  const mappingPath = join(directory, "mapping.json")
  const commandRun = async (args: readonly string[]) => {
    const process = {
      env: {
        HOME: directory,
        AUTHWORKS_BASE_URL: target.url.origin,
        AUTHWORKS_TOKEN: authworksToken,
        ZITADEL_BASE_URL: source.url.origin,
        ZITADEL_TOKEN: zitadelToken,
      },
      exitCode: undefined as number | string | undefined,
      stderr: { write: (text: string) => void output.push(text) },
      stdout: { write: (text: string) => void output.push(text) },
    }
    await run(
      buildApplication(zitadelMigrationCliCommands, { name: "test", scanner: { caseStyle: "allow-kebab-for-camel" } }),
      args,
      {
        process,
      },
    )
    return process.exitCode
  }
  try {
    await writeFile(mappingPath, JSON.stringify({ projects: { "source-project": projectId } }))
    const args = ["project-roles", "--mapping", mappingPath, "--realm-id", realmId]
    expect(await commandRun(args)).toBe(1)
    expect(await commandRun([...args, "--apply"])).toBe(1)
    await writeFile(mappingPath, JSON.stringify({ projects: {}, roles: {} }))
    expect(await commandRun(args)).toBe(1)
    const text = output.join("")
    expect(text).toContain("Refused [REDACTED]")
    expect(text).toContain("--apply requires --journal")
    expect(text).toContain("mapping file is invalid")
    expect(text).not.toContain(authworksToken)
    expect(text).not.toContain(zitadelToken)
    expect(writes).toEqual([])
  } finally {
    await source.stop(true)
    await target.stop(true)
    await rm(directory, { force: true, recursive: true })
  }
})
