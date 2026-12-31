const tabLimit = 8

export function accountOrganizationSelectorModeGet(count: number): "select" | "tabs" {
  return count > tabLimit ? "select" : "tabs"
}
