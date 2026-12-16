export type AuthenticatedSuiteAppUrls = {
  readonly billing: string
  readonly offers: string
  readonly atlas: string
  readonly crm: string
  readonly archive: string
}

/** Resolves the suite app URLs: `contentoren.de` hosts use production, every other host the wonder1.de preview. */
export function authenticatedSuiteAppUrls(hostname: string): AuthenticatedSuiteAppUrls {
  const production = hostname === "contentoren.de" || hostname.endsWith(".contentoren.de")
  return production
    ? {
        billing: "https://billing.contentoren.de",
        offers: "https://offers.contentoren.de/admin",
        atlas: "https://atlas.contentoren.de",
        crm: "https://crm.contentoren.de",
        archive: "https://archive.contentoren.de",
      }
    : {
        billing: "https://billing.wonder1.de",
        offers: "https://offers.wonder1.de/admin",
        atlas: "https://atlas.wonder1.de",
        crm: "https://crm.wonder1.de",
        archive: "https://archive.wonder1.de",
      }
}
