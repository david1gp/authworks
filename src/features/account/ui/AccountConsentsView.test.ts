import { expect, test } from "bun:test"
import { type JsxElement, type Node, ScriptKind } from "typescript/ast"
import { isJsxElement } from "typescript/ast/is"
import { API } from "typescript/async"
import { englishCatalog } from "../../../ui/i18n/model/englishCatalog.js"
import { languagesSupported } from "../../../ui/i18n/model/languagesSupported.js"
import { translationCsvParse } from "../../../ui/i18n/model/translationCsvParse.js"

test("application consents are one summary tile whose management list revokes through the shared confirmation", async () => {
  const source = await Bun.file(new URL("./AccountConsentsView.tsx", import.meta.url)).text()
  await using api = new API({ cwd: process.cwd() })
  await using retained = await api.createSourceFile("AccountConsentsView.tsx", source, { scriptKind: ScriptKind.TSX })
  const tree = retained.sourceFile
  const elements: JsxElement[] = []
  const visit = (node: Node) => {
    if (isJsxElement(node)) elements.push(node)
    node.forEachChild(visit)
  }
  visit(tree)
  const name = (element: JsxElement) => element.openingElement.tagName.getText(tree)
  const ancestor = (node: Node, tag: string): JsxElement | undefined => {
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (isJsxElement(parent) && name(parent) === tag) return parent
    }
    return undefined
  }
  const panels = elements.filter((element) => name(element) === "AccountPanel")
  expect(panels).toHaveLength(1)
  const panel = panels[0]!
  const opening = panel.openingElement.getText(tree)
  expect(opening).toContain("icon={mdiApplicationOutline}")
  expect(opening).toContain("facts={[state.summaryValue()]}")
  expect(opening).toContain('manageLabel={messageTranslate("account.tile.manage")}')
  expect(opening).toContain('title={messageTranslate("account.access.consentTitle")}')
  // The description lives in the management area, not in the summary tile.
  expect(opening).toContain('description={messageTranslate("account.access.consentDescription")}')
  const boundary = elements.find((element) => name(element) === "AccountStateBoundary")!
  expect(ancestor(boundary, "AccountPanel")).toBe(panel)
  expect(boundary.openingElement.getText(tree)).toContain("onRetry={props.onRetry}")
  expect(source).toContain("<For each={props.consents}>")
  expect(source).toContain("title={consent.clientId}")
  expect(source).toContain("onClick={() => void state.consentRevoke(consent.clientId)}")
  expect(source).toContain("disabled={state.revokeDisabled(consent.clientId)}")
  expect(source).toContain('tone="danger"')
  expect(elements.some((element) => name(element) === "AuthenticatedDialog")).toBe(false)
})

test("new consent labels exist in every supported locale with intact count, client and date placeholders", async () => {
  const keys = [
    "account.access.consentCount",
    "account.access.consentCountOne",
    "account.access.consentManage",
    "account.access.consentTitle",
    "account.access.consentUpdated",
  ] as const
  for (const language of languagesSupported.filter((language) => language.code !== "en")) {
    const csv = await Bun.file(new URL(`../../../../public/i18n/${language.code}.csv`, import.meta.url)).text()
    const parsed = translationCsvParse(csv)
    expect(parsed.success).toBe(true)
    if (!parsed.success) continue
    for (const key of keys) {
      expect(parsed.data[key]).toBeTruthy()
      expect((parsed.data[key]?.match(/\{\w+\}/g) ?? []).sort()).toEqual(
        (englishCatalog[key].match(/\{\w+\}/g) ?? []).sort(),
      )
      expect(csv.split("\n").filter((line) => line.startsWith(`${key},`))).toHaveLength(1)
    }
  }
})
