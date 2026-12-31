export function productionStepUpRefusalIs(failure: { readonly code?: string }): boolean {
  return (
    failure.code === "sessions.assurance-required" ||
    failure.code === "organizations.assurance-required" ||
    failure.code === "authorization.insufficient-assurance"
  )
}
