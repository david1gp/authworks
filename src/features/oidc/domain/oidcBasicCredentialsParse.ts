type OidcBasicCredentials = {
  readonly clientId: string
  readonly clientSecret?: string
}

/**
 * Parse OAuth Basic credentials: split the base64-decoded value on the first
 * colon, then form-decode each component as required by RFC 6749 §2.3.1.
 */
export function oidcBasicCredentialsParse(
  authorization: string | undefined,
  body: Record<string, string>,
): (OidcBasicCredentials & { readonly success: true }) | { readonly success: false } {
  const bodyClientId = body.client_id
  const bodyClientSecret = body.client_secret
  if (authorization === undefined) {
    if (bodyClientId === undefined) return { success: false }
    return {
      clientId: bodyClientId,
      ...(bodyClientSecret === undefined ? {} : { clientSecret: bodyClientSecret }),
      success: true,
    }
  }
  const basic = /^Basic\s+(\S+)$/i.exec(authorization)
  if (basic === null) return { success: false }
  try {
    const decoded = Buffer.from(basic[1] ?? "", "base64").toString("utf8")
    const separator = decoded.indexOf(":")
    if (separator < 1 || bodyClientSecret !== undefined) return { success: false }
    const clientId = decodeURIComponent(decoded.slice(0, separator).replace(/\+/g, " "))
    const clientSecret = decodeURIComponent(decoded.slice(separator + 1).replace(/\+/g, " "))
    if (bodyClientId !== undefined && bodyClientId !== clientId) return { success: false }
    return { clientId, clientSecret, success: true }
  } catch (_error) {
    return { success: false }
  }
}
