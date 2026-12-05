import { describe, expect, mock, test } from "bun:test"

mock.module("solid-js", () => ({
  createEffect: (compute: () => unknown, apply: (next: unknown) => unknown, options?: { defer?: boolean }) => {
    const next = compute()
    if (!options?.defer) apply(next)
  },
  createSignal: <T>(initial: T) => {
    let value = initial
    return [() => value, (next: T) => (value = next)] as const
  },
  untrack: <T>(read: () => T) => read(),
}))

const { organizationAdminDemoAdapterCreate } = await import(
  "../../src/features/organizations/ui/organizationAdminDemoAdapterCreate.js"
)
const { organizationAdminPageStateCreate } = await import(
  "../../src/features/organizations/ui/organizationAdminPageStateCreate.js"
)
const { productionOrganizationOptionUpdate } = await import(
  "../../src/ui/production/productionOrganizationOptionUpdate.js"
)

const organizationId = "01900000-0000-7000-8000-000000000011"

describe("organization rename reaches the shell organization list", () => {
  test("a successful rename reports the new name and slug, which update the shell entry", async () => {
    const adapter = organizationAdminDemoAdapterCreate(() => "success")
    const reported: { id: string; name: string; slug: string }[] = []
    const page = organizationAdminPageStateCreate({
      adapter,
      confirm: () => true,
      onOrganizationUpdated: (organization) =>
        reported.push({ id: organization.id, name: organization.name, slug: organization.slug }),
      organizationId: () => organizationId,
      screen: () => "configuration",
    })

    await page.organizationRename("Renamed Holdings")
    expect(reported).toHaveLength(1)
    expect(reported[0]?.name).toBe("Renamed Holdings")

    const shellList = [
      { id: organizationId, label: "Old name", slug: "old-name" },
      { id: "other-org", label: "Other", slug: "other" },
    ]
    const updated = productionOrganizationOptionUpdate(shellList, {
      id: reported[0]?.id ?? "",
      name: reported[0]?.name ?? "",
      slug: reported[0]?.slug ?? "",
    })
    expect(updated[0]?.label).toBe("Renamed Holdings")
    expect(updated[1]).toEqual({ id: "other-org", label: "Other", slug: "other" })
  })

  test("a successful slug change reports the new slug before the caller navigates to it", async () => {
    const adapter = organizationAdminDemoAdapterCreate(() => "success")
    const reported: string[] = []
    const page = organizationAdminPageStateCreate({
      adapter,
      confirm: () => true,
      onOrganizationUpdated: (organization) => reported.push(organization.slug),
      organizationId: () => organizationId,
      screen: () => "configuration",
    })

    const updated = await page.organizationSlugSet("renamed-holdings")
    expect(updated?.slug).toBe("renamed-holdings")
    expect(reported).toEqual(["renamed-holdings"])
  })
})
