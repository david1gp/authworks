const organizationSlugReserved = new Set(["new", "unassigned"])

export function organizationSlugSuggest(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "")
    .slice(0, 64)
    .replace(/-+$/, "")
  if (slug.length === 0 || organizationSlugReserved.has(slug)) return "organization"
  return slug
}
