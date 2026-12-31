export const productionApiFetchLookupPatterns: readonly RegExp[] = [
  /^\/realms\/[^/]+$/,
  /^\/realms\/[^/]+\/organizations$/,
  /^\/realms\/[^/]+\/organization-roles$/,
  /^\/realms\/[^/]+\/projects$/,
  /^\/realms\/[^/]+\/projects\/roles$/,
  /^\/realms\/[^/]+\/organizations\/[^/]+\/teams$/,
  /^\/realms\/[^/]+\/organizations\/[^/]+\/users\/summary$/,
]
