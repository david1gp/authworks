export function organizationAdminListSearchSelect(search: string): string {
  return new URLSearchParams(search).get("q") ?? ""
}
