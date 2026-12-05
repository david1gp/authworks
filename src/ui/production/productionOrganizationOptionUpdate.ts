import type { ProductionContextOption } from "./productionContextOption.js"

/** Replaces the label and slug of one organization option after a rename; the other entries are kept as they are. */
export function productionOrganizationOptionUpdate(
  options: readonly ProductionContextOption[],
  organization: { readonly id: string; readonly name: string; readonly slug: string },
): readonly ProductionContextOption[] {
  return options.map((item) =>
    item.id === organization.id ? { ...item, label: organization.name, slug: organization.slug } : item,
  )
}
