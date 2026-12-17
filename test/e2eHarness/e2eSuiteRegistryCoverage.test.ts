import { expect, test } from "bun:test"
import { Glob } from "bun"
import { e2eSuiteRegistryList } from "../../e2e/harness/e2eSuiteRegistryList.js"

function e2eSpecFilesList(): string[] {
  const patterns = ["e2e/*.spec.ts", "e2e/workflows/*/*.spec.ts"]
  const files = patterns.flatMap((pattern) => [...new Glob(pattern).scanSync({ cwd: process.cwd() })])
  return files.sort()
}

test("every e2e spec file is registered in exactly one suite", () => {
  const registered = e2eSuiteRegistryList({ workflowExists: () => true }).flatMap((suite) => suite.files)
  const counts = new Map<string, number>()
  for (const file of registered) counts.set(file, (counts.get(file) ?? 0) + 1)
  const specs = e2eSpecFilesList()
  expect(specs.length).toBeGreaterThan(0)
  expect(specs.filter((file) => (counts.get(file) ?? 0) === 0)).toEqual([])
  expect([...counts].filter(([, count]) => count > 1).map(([file]) => file)).toEqual([])
  expect(registered.filter((file) => !specs.includes(file))).toEqual([])
})

test("e2e suite registry has unique suite names", () => {
  const names = e2eSuiteRegistryList({ workflowExists: () => true }).map((suite) => suite.name)
  expect(new Set(names).size).toBe(names.length)
})
