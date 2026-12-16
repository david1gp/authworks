import type { Page } from "@playwright/test"
import { adminCurrentSessionFixture } from "./fixtures/adminCurrentSessionFixture.js"
import { adminOrganizationDiscoveryFixture } from "./fixtures/adminOrganizationDiscoveryFixture.js"
import { adminRealmFixture } from "./fixtures/adminRealmFixture.js"

type ProductionAdminSessionBootstrapOptions = {
  readonly organizationId: string
  readonly organizationName: string
  readonly realmId: string
}

export async function productionAdminSessionBootstrap(
  page: Page,
  options: ProductionAdminSessionBootstrapOptions,
): Promise<void> {
  const { organizationId, organizationName, realmId } = options
  // Trailing wildcard: newer Playwright route globs match the query string, so the
  // host-based rediscovery call (/organization-discovery?domain=...) must match too.
  await page.route("**/organization-discovery*", (route) =>
    route.fulfill({
      json: adminOrganizationDiscoveryFixture({ organizationId, organizationName, realmId }).body,
    }),
  )
  await page.route(`**/realms/${realmId}/sessions/current`, (route) =>
    route.fulfill({
      json: adminCurrentSessionFixture({ realmId }).body,
    }),
  )
  await page.route(`**/realms/${realmId}`, (route) =>
    route.fulfill({
      json: adminRealmFixture({ realmId }).body,
    }),
  )
}
