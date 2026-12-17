const e2eMailSinkUrlPattern = /https?:\/\/[^\s"\\'<>]+/g

/**
 * Returns the first URL in a mail block whose path equals `pathname` (for example
 * `/login/verify-email`). The logged body is JSON inside a console string, so URLs are cut at the
 * first quote or backslash.
 */
export function e2eMailSinkLinkExtract(block: string, pathname: string): string | undefined {
  for (const candidate of block.matchAll(e2eMailSinkUrlPattern)) {
    const url = candidate[0]
    try {
      if (new URL(url).pathname === pathname) return url
    } catch {
      // Not a URL; keep scanning.
    }
  }
  return undefined
}
