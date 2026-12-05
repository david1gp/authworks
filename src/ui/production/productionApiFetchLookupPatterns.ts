/**
 * Slow-changing lookup endpoints that production GETs may reuse for a longer window. Realm and organization ids are
 * path params; query strings are not part of the match. Matches are anchored to the whole pathname.
 */
export const productionApiFetchLookupPatterns: readonly RegExp[] = [
  /^\/realms\/[^/]+$/,
  /^\/realms\/[^/]+\/organizations$/,
  /^\/realms\/[^/]+\/organization-roles$/,
  /^\/realms\/[^/]+\/projects$/,
  /^\/realms\/[^/]+\/projects\/roles$/,
  /^\/realms\/[^/]+\/organizations\/[^/]+\/teams$/,
  /^\/realms\/[^/]+\/organizations\/[^/]+\/users\/summary$/,
]
