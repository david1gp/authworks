import { afterAll, beforeAll, expect, mock, test } from "bun:test"
import { randomUUID } from "node:crypto"
import { unlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import solid from "@solidjs/vite-plugin"
import { Window } from "happy-dom"

// The panel and its detail are compiled with the Solid transform into the production folder so their relative
// imports keep resolving. Only the authenticated button primitives are replaced by plain DOM stubs.
const productionDir = new URL("../../src/ui/production/", import.meta.url)
const run = randomUUID()
const generated: string[] = []
const generatedPath = (name: string) => join(productionDir.pathname, `.errorDetailRuntime-${run}-${name}`)

mock.module("#ui/static/icon/Icon.jsx", () => ({ Icon: () => document.createElement("svg") }))
mock.module("#ui/static/loaders/LoaderSpin4Square.jsx", () => ({
  LoaderSpin4Square: () => document.createElement("span"),
}))

const stubs = {
  "AuthenticatedButton.mjs": `export function AuthenticatedButton(props) {
  const button = document.createElement("button")
  button.textContent = typeof props.children === "string" ? props.children : ""
  return button
}
`,
  "AuthenticatedCopyButton.mjs": `export function AuthenticatedCopyButton(props) {
  const button = document.createElement("button")
  button.setAttribute("aria-label", "Copy " + props.label)
  button.setAttribute("data-copy-value", props.value)
  return button
}
`,
}

async function compileSolidFile(sourceName: string, outputName: string, replacements: [string, string][]) {
  const sourcePath = new URL(sourceName, productionDir)
  const transform = solid().find((entry) => entry.name === "solid")?.transform
  if (transform === undefined) throw new Error("Solid plugin did not expose a transform hook.")
  const hook = (typeof transform === "function" ? transform : transform.handler) as unknown as (
    code: string,
    id: string,
  ) => string | { readonly code: string }
  const transformed = await hook.call(
    { environment: undefined },
    await Bun.file(sourcePath).text(),
    sourcePath.pathname,
  )
  let code = typeof transformed === "string" ? transformed : transformed.code
  for (const [from, to] of replacements) code = code.replace(from, to)
  const outputPath = generatedPath(outputName)
  await Bun.write(outputPath, new Bun.Transpiler({ loader: "ts" }).transformSync(code))
  generated.push(outputPath)
  return outputPath
}

let ProductionStatePanel: typeof import("../../src/ui/production/ProductionStatePanel.js").ProductionStatePanel
let createComponent: typeof import("solid-js").createComponent
let render: typeof import("@solidjs/web").render

beforeAll(async () => {
  for (const [name, source] of Object.entries(stubs)) {
    await writeFile(generatedPath(name), source)
    generated.push(generatedPath(name))
  }
  const stubButton = `./.errorDetailRuntime-${run}-AuthenticatedButton.mjs`
  const stubCopy = `./.errorDetailRuntime-${run}-AuthenticatedCopyButton.mjs`
  const detailPath = await compileSolidFile("ProductionErrorDetail.tsx", "ProductionErrorDetail.mjs", [
    ["../authenticated/AuthenticatedCopyButton.js", stubCopy],
  ])
  const panelPath = await compileSolidFile("ProductionStatePanel.tsx", "ProductionStatePanel.mjs", [
    ["../authenticated/AuthenticatedButton.js", stubButton],
    ["./ProductionErrorDetail.js", `./${detailPath.split("/").pop()}`],
  ])
  ProductionStatePanel = (await import(pathToFileURL(panelPath).href)).ProductionStatePanel
  const solidRuntime = await import("solid-js")
  createComponent = solidRuntime.createComponent
  render = (await import("@solidjs/web")).render
})

afterAll(async () => {
  mock.restore()
  for (const path of generated) await unlink(path).catch(() => undefined)
})

const browserNames = ["window", "document", "Node", "Element", "HTMLElement", "SVGElement", "Text"] as const

function withDom<T>(run: (browser: Window) => T): T {
  const browser = new Window()
  const globals = globalThis as unknown as Record<string, unknown>
  const previous = new Map(browserNames.map((name) => [name, globals[name]]))
  for (const name of browserNames) globals[name] = name === "window" ? browser : browser[name]
  try {
    return run(browser)
  } finally {
    for (const name of browserNames) globals[name] = previous.get(name)
  }
}

test("error panel shows the message, code and request id of the failed request", () => {
  withDom((browser) => {
    const root = browser.document.createElement("div")
    render(
      () =>
        createComponent(ProductionStatePanel, {
          errorDetail: {
            code: "platform.http",
            message: "The account could not be deleted.",
            requestId: "request-abc-123",
            status: 500,
          },
          state: "error",
        }),
      root as unknown as Parameters<typeof render>[1],
    )

    expect(root.querySelector("h2")?.textContent).toBe("Something went wrong.")
    expect(root.querySelector('[data-error-code="platform.http"]')).not.toBeNull()
    expect(root.textContent).toContain("The account could not be deleted.")
    expect(root.textContent).toContain("platform.http")
    expect(root.querySelector("[data-request-id]")?.textContent).toBe("request-abc-123")
    expect(root.querySelector("[data-copy-value]")?.getAttribute("data-copy-value")).toBe("request-abc-123")
  })
})

test("error panel without an error detail keeps the generic detail and shows no request id", () => {
  withDom((browser) => {
    const root = browser.document.createElement("div")
    render(
      () => createComponent(ProductionStatePanel, { detail: "Custom detail.", state: "error" }),
      root as unknown as Parameters<typeof render>[1],
    )

    expect(root.textContent).toContain("Custom detail.")
    expect(root.querySelector("[data-request-id]")).toBeNull()
    expect(root.querySelector("[data-error-code]")).toBeNull()
  })
})
