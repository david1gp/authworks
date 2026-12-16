import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import * as v from "valibot"
import type { E2eRouteFixture } from "../../e2e/fixtures/e2eRouteFixture.js"
import { serverApplicationCreate } from "../../src/compositions/serverApplicationCreate.js"

let app: ReturnType<typeof serverApplicationCreate> | undefined

function routeNormalize(path: string): string {
  return path.replace(/:[^/]+|\{[^/]+\}/g, ":param")
}

export function e2eRouteFixtureContractCheck(fixtures: readonly E2eRouteFixture[]): void {
  if (!app) {
    const directory = mkdtempSync(join(tmpdir(), "authworks-mock-contract-"))
    app = serverApplicationCreate({ databasePath: join(directory, "authworks.sqlite") })
    const created = app
    process.once("exit", () => {
      if (created.success) created.data.stop()
      rmSync(directory, { recursive: true, force: true })
    })
  }
  if (!app.success) throw new Error(`Failed to compose server: ${app.errorMessage}`)
  const failures: string[] = []
  for (const fixture of fixtures) {
    if (
      !app.data.routes.some(
        (route) =>
          route.method === fixture.method && routeNormalize(route.path) === routeNormalize(fixture.serverRoute),
      )
    ) {
      failures.push(`${fixture.name}: route ${fixture.method} ${fixture.serverRoute} is not registered`)
    }
    const parsed = v.safeParse(fixture.responseSchema, fixture.body)
    if (!parsed.success) {
      for (const issue of parsed.issues) {
        failures.push(`${fixture.name}: ${v.getDotPath(issue) ?? "<root>"}: ${issue.message}`)
      }
    }
  }
  if (failures.length > 0) throw new Error(failures.join("\n"))
}
