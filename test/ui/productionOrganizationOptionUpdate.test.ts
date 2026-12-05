import { describe, expect, test } from "bun:test"
import { productionOrganizationOptionUpdate } from "../../src/ui/production/productionOrganizationOptionUpdate.js"

describe("productionOrganizationOptionUpdate", () => {
  test("a renamed organization takes its new label and slug and keeps its image", () => {
    const options = [
      { id: "org-1", imageUrl: "https://cdn.example/logo.png", label: "Acme", slug: "acme" },
      { id: "org-2", label: "Field Notes", slug: "field-notes" },
    ]
    const updated = productionOrganizationOptionUpdate(options, { id: "org-1", name: "Acme Labs", slug: "acme-labs" })
    expect(updated).toEqual([
      { id: "org-1", imageUrl: "https://cdn.example/logo.png", label: "Acme Labs", slug: "acme-labs" },
      { id: "org-2", label: "Field Notes", slug: "field-notes" },
    ])
    expect(options[0]?.label).toBe("Acme")
  })

  test("an unknown organization leaves the list unchanged", () => {
    const options = [{ id: "org-1", label: "Acme", slug: "acme" }]
    expect(productionOrganizationOptionUpdate(options, { id: "org-9", name: "X", slug: "x" })).toEqual(options)
  })
})
