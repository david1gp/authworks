export function directoryTeamSlugSuggest(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "")
  return slug.slice(0, 64).replace(/-+$/, "")
}
