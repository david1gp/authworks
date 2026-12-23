import { afterAll, beforeAll, expect, mock, test } from "bun:test"
import { randomUUID } from "node:crypto"
import { unlink } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import solid from "@solidjs/vite-plugin"
import { Window } from "happy-dom"
import type { AccountEffectiveAccessGroup } from "../../src/features/account/public/accountEffectiveAccessGroupSchema.js"
import type { OrganizationMe } from "../../src/features/organizations/public/organizationMeSchema.js"

type AccountOrganizationAccessView =
  (typeof import("../../src/features/account/ui/AccountOrganizationAccessView.js"))["AccountOrganizationAccessView"]

const globalValues = globalThis as unknown as Record<string, unknown>
const globalNames = ["window", "document", "Node", "Element", "HTMLElement", "SVGElement", "Text"] as const
const previousGlobals = new Map<string, unknown>()
const compiledViewPath = join(import.meta.dirname, `.account-organization-access-view-${randomUUID()}.mjs`)

let accountOrganizationAccessView: AccountOrganizationAccessView
let createComponent: typeof import("solid-js").createComponent

beforeAll(async () => {
  const sourceRoot = resolve(import.meta.dirname, "../../")
  const plugin = solid().find((entry) => entry.name === "solid")!
  const transform = plugin.transform
  if (transform === undefined) throw new Error("Solid plugin did not expose a transform hook.")
  const transformHook = (typeof transform === "function" ? transform : transform.handler) as unknown as (
    code: string,
    id: string,
  ) => string | { readonly code: string }
  const sourceResolve = async (path: string) => {
    const candidates = [
      path,
      path.endsWith(".js") ? `${path.slice(0, -3)}.ts` : undefined,
      path.endsWith(".js") ? `${path.slice(0, -3)}.tsx` : undefined,
      path.endsWith(".jsx") ? `${path.slice(0, -4)}.tsx` : undefined,
      `${path}.ts`,
      `${path}.tsx`,
    ].filter((candidate): candidate is string => candidate !== undefined)
    for (const candidate of candidates) {
      if (await Bun.file(candidate).exists()) return candidate
    }
    return undefined
  }
  const build = await Bun.build({
    entrypoints: [resolve(sourceRoot, "src/features/account/ui/AccountOrganizationAccessView.tsx")],
    external: ["solid-js", "@solidjs/web"],
    format: "esm",
    plugins: [
      {
        name: "account-organization-access-solid-test",
        setup(build) {
          build.onResolve({ filter: /^#ui\// }, async ({ path }) => {
            const resolved = await sourceResolve(resolve(sourceRoot, "ui", path.slice(4)))
            return resolved === undefined ? undefined : { path: resolved }
          })
          build.onResolve({ filter: /^\./ }, async ({ path, importer }) => {
            const resolved = await sourceResolve(resolve(importer ? dirname(importer) : sourceRoot, path))
            return resolved === undefined ? undefined : { path: resolved }
          })
          build.onLoad({ filter: /\.(?:ts|tsx|jsx)$/ }, async ({ path }) => {
            const source = await Bun.file(path).text()
            if (!path.endsWith(".tsx") && !path.endsWith(".jsx")) return { contents: source, loader: "ts" as const }
            const transformed = await transformHook.call({ environment: undefined }, source, path)
            const code = typeof transformed === "string" ? transformed : transformed?.code
            if (typeof code !== "string") throw new Error(`${path} did not compile for the runtime regression test.`)
            return { contents: new Bun.Transpiler({ loader: "ts" }).transformSync(code), loader: "js" as const }
          })
          build.onLoad({ filter: /\.module\.css$/ }, () => ({ contents: "export default {}", loader: "js" as const }))
        },
      },
    ],
  })
  if (!build.success) throw new Error("AccountOrganizationAccessView did not compile for the runtime regression test.")
  const output = build.outputs[0]
  if (output === undefined) throw new Error("AccountOrganizationAccessView produced no runtime test output.")
  await Bun.write(compiledViewPath, output)
  const solidRuntime = await import("solid-js")
  createComponent = solidRuntime.createComponent
})

afterAll(async () => {
  mock.restore()
  await unlink(compiledViewPath)
})

const organizationAccess = (id: string, name: string, logoUrl?: string): OrganizationMe => ({
  branding: logoUrl
    ? {
        dark: {
          backgroundColor: "#111111",
          fontColor: "#ffffff",
          logoUrl: `${logoUrl}?theme=dark`,
          primaryColor: "#4455ee",
          warnColor: "#dd2222",
        },
        disableWatermark: false,
        light: {
          backgroundColor: "#ffffff",
          fontColor: "#111111",
          logoUrl,
          primaryColor: "#4455ee",
          warnColor: "#dd2222",
        },
        themeMode: "system",
      }
    : undefined,
  membership: {
    createdAt: 1,
    id: `membership-${id}`,
    organizationId: id,
    realmId: "realm-1",
    roles: ["member"],
    updatedAt: 1,
    userId: "user-1",
  },
  organization: {
    createdAt: 1,
    id,
    name,
    realmId: "realm-1",
    slug: `slug-${id}`,
    status: "active",
    updatedAt: 1,
  },
})

const domSetup = () => {
  const browserWindow = new Window()
  const browserGlobals = {
    Element: browserWindow.Element,
    HTMLElement: browserWindow.HTMLElement,
    Node: browserWindow.Node,
    SVGElement: browserWindow.SVGElement,
    Text: browserWindow.Text,
    document: browserWindow.document,
    window: browserWindow,
  }
  for (const name of globalNames) {
    previousGlobals.set(name, globalValues[name])
    globalValues[name] = browserGlobals[name]
  }
  return browserWindow
}

const domRestore = () => {
  for (const name of globalNames) {
    const previous = previousGlobals.get(name)
    if (previous === undefined) delete globalValues[name]
    else globalValues[name] = previous
  }
  previousGlobals.clear()
}

const renderView = async (
  effectiveAccessStatus: "error" | "loading" | "ready",
  effectiveAccessError?: string,
  organizationStatus: "error" | "loading" | "ready" | "empty" | "permission-denied" = "ready",
  access?: { readonly group: AccountEffectiveAccessGroup; readonly onLoadMore: () => void },
  options?: { readonly count?: number; readonly onRetry?: () => void },
) => {
  const browserWindow = domSetup()
  accountOrganizationAccessView ??= (await import(pathToFileURL(compiledViewPath).href)).AccountOrganizationAccessView
  const render = (await import("@solidjs/web")).render
  const root = browserWindow.document.createElement("div")
  browserWindow.document.body.append(root)
  const organizations = [
    organizationAccess("alpha", "Alpha Organization"),
    organizationAccess("beta", "Beta Organization", "https://assets.example.com/beta.svg"),
  ]
  if (options?.count !== undefined) {
    organizations.splice(
      0,
      organizations.length,
      ...Array.from({ length: options.count }, (_, index) =>
        organizationAccess(`org-${index}`, `Organization ${index}`),
      ),
    )
  }
  const props = {
    activeOrganizationId: "alpha",
    effectiveAccessError,
    effectiveAccessGroup: access?.group,
    effectiveAccessNextPageToken: access === undefined ? undefined : "next-page",
    effectiveAccessPending: false,
    effectiveAccessStatus,
    onEffectiveAccessLoadMore: access?.onLoadMore ?? (() => {}),
    onEffectiveAccessRetry: () => {},
    onOrganizationRetry: options?.onRetry ?? (() => {}),
    onOrganizationSelect: () => {},
    organizations,
    organizationStatus,
    viewedOrganization: organizations[1] ?? organizations[0],
    viewedOrganizationId: organizations[1]?.organization.id ?? organizations[0]?.organization.id,
  }
  const dispose = render(
    () => createComponent(accountOrganizationAccessView, props),
    root as unknown as Parameters<typeof render>[1],
  )
  await Promise.resolve()
  return { dispose, root }
}

test("shows a collapsed organization tile and read-only membership while effective access loads", async () => {
  const { dispose, root } = await renderView("loading")

  const tile = root.querySelector("[data-account-tile]")
  expect(tile?.textContent).toContain("2 organizations")
  expect(tile?.textContent).toContain("Alpha Organization (active)")
  expect(tile?.textContent).not.toContain("Beta Organization")
  expect(tile?.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded")).toBe("false")
  expect(root.querySelector("[data-account-panel-area]")?.hasAttribute("hidden")).toBe(true)
  const panel = root.querySelector('[role="tabpanel"]')
  expect(panel?.textContent).toContain("Beta Organization")
  expect(panel?.textContent).toContain("beta")
  expect(panel?.textContent).toContain("member")
  expect(panel?.textContent).not.toContain("Make active organization")
  expect(root.textContent).not.toContain("Switch organization")
  expect(panel?.querySelector('[data-content-state="loading"]')).not.toBeNull()
  expect(root.querySelectorAll('[data-content-state="loading"]')).toHaveLength(1)
  expect(root.querySelector('[data-content-state="loading"]')).toBe(panel?.lastElementChild ?? null)
  expect(root.querySelector('[role="tablist"] [data-content-state]')).toBeNull()
  expect(root.querySelectorAll('img[src="https://assets.example.com/beta.svg"]')).toHaveLength(2)
  expect(root.querySelectorAll('img[src="https://assets.example.com/beta.svg?theme=dark"]')).toHaveLength(2)
  expect(root.querySelectorAll('img[alt=""]')).toHaveLength(4)
  expect(panel?.querySelector('span[aria-hidden="true"] svg')).not.toBeNull()

  dispose()
  domRestore()
})

test("keeps selected organization membership and retry visible without session switching on access failure", async () => {
  const { dispose, root } = await renderView("error", "Effective access failed.")

  const panel = root.querySelector('[role="tabpanel"]')
  expect(panel?.textContent).toContain("Beta Organization")
  expect(panel?.textContent).toContain("beta")
  expect(panel?.textContent).toContain("member")
  expect(panel?.textContent).not.toContain("Make active organization")
  expect(panel?.querySelector('[data-content-state="error"]')?.textContent).toContain("Effective access failed.")
  expect(panel?.querySelector('[data-content-state="error"] button')?.textContent).toContain("Try again")
  expect(root.querySelectorAll('[data-content-state="error"]')).toHaveLength(1)
  expect(root.querySelectorAll('[data-content-state="error"] button')).toHaveLength(1)
  expect(root.querySelector('[data-content-state="error"]')).toBe(panel?.lastElementChild ?? null)
  expect(root.querySelector('[role="tablist"] [data-content-state]')).toBeNull()

  dispose()
  domRestore()
})

test("summarizes the membership count in the tile while helper text stays in the collapsed area", async () => {
  const { dispose, root } = await renderView("loading")

  const tile = root.querySelector("[data-account-tile]")
  const area = root.querySelector("[data-account-panel-area]")
  expect(tile?.textContent).toContain("2 organizations")
  expect(tile?.textContent).not.toContain("Select an organization")
  expect(area?.hasAttribute("hidden")).toBe(true)
  expect(area?.textContent).toContain("Select an organization to view its membership")
  expect(root.querySelectorAll('[role="tab"]')).toHaveLength(2)
  // One Manage toggle plus the two organization tabs.
  expect(root.querySelectorAll("button")).toHaveLength(3)

  dispose()
  domRestore()
})

test("organization loading, failure, denial and empty states are visible without memberships", async () => {
  for (const status of ["loading", "error", "permission-denied", "empty"] as const) {
    let retries = 0
    const { dispose, root } = await renderView("loading", undefined, status, undefined, {
      count: 0,
      onRetry: () => retries++,
    })
    const expected = status === "permission-denied" ? "inaccessible" : status
    const boundary = root.querySelector(`[data-content-state="${expected}"]`)
    expect(boundary).not.toBeNull()
    if (status !== "empty") expect(root.textContent).not.toContain("This account does not belong to an organization.")
    if (status === "empty") expect(boundary?.textContent).toContain("This account does not belong to an organization.")
    if (status === "error") {
      boundary?.querySelector("button")?.click()
      expect(retries).toBe(1)
    } else expect(boundary?.querySelector("button")).toBeNull()
    dispose()
    domRestore()
  }
})

test("organization panel is labelled by its heading for single, tab and select pickers", async () => {
  for (const count of [1, 2, 9]) {
    const { dispose, root } = await renderView("loading", undefined, "ready", undefined, { count })
    const panel = root.querySelector('[role="tabpanel"], [role="region"]')
    const label = panel?.getAttribute("aria-labelledby")
    expect(label).toBeTruthy()
    expect(root.querySelector(`#${label}`)?.tagName).toBe("H4")
    expect(panel?.getAttribute("role")).toBe(count === 2 ? "tabpanel" : "region")
    dispose()
    domRestore()
  }
})

test("organization permissions can coexist with an empty project access list", async () => {
  const membership = organizationAccess("beta", "Beta Organization")
  const { dispose, root } = await renderView("ready", undefined, "ready", {
    group: {
      organization: membership.organization,
      entries: [
        {
          id: "organization:beta",
          organization: membership,
          permissions: ["organization.read"],
          roleKeys: ["member"],
          source: "membership",
        },
      ],
    },
    onLoadMore: () => {},
  })
  expect(root.textContent).toContain("organization.read")
  expect(root.textContent).toContain("No project access is listed for this organization.")
  expect(root.textContent).not.toContain("no active organization or project access")
  dispose()
  domRestore()
})

test("keeps access provenance and pagination within the selected organization's expanded card", async () => {
  const membership = organizationAccess("beta", "Beta Organization")
  let loadMoreCount = 0
  const { dispose, root } = await renderView("ready", undefined, "ready", {
    group: {
      organization: membership.organization,
      entries: [
        {
          id: "project:beta:organization:beta",
          organization: membership,
          permissions: ["project.read"],
          project: {
            authorizationRequired: true,
            createdAt: 1,
            id: "beta-project",
            name: "Beta project",
            organizationId: "beta",
            projectAccessRequired: true,
            realmId: "realm-1",
            status: "active",
            updatedAt: 1,
          },
          roleKeys: ["member"],
          source: "membership",
        },
      ],
    },
    onLoadMore: () => loadMoreCount++,
  })

  const card = root.querySelector("details")
  expect(card?.open).toBe(false)
  card?.setAttribute("open", "")
  const panel = root.querySelector('[role="tabpanel"]')
  expect(panel?.textContent).toContain("Beta project")
  expect(panel?.textContent).toContain("Access source: membership")
  const loadMore = [...(panel?.querySelectorAll("button") ?? [])].find((button) =>
    button.textContent?.includes("Load more access"),
  )
  expect(loadMore).toBeDefined()
  loadMore?.click()
  expect(loadMoreCount).toBe(1)

  dispose()
  domRestore()
})
