/**
 * Masks everything that may be an email address. A plain address keeps the first character of the local part and
 * of the domain. Any other word containing `@`, such as a quoted address or a list without spaces, is masked entirely.
 */
export function zitadelProjectRolesTextMask(value: string): string {
  return value.replace(/"[^"]*"@\S*|\S*@\S*/g, (word) => {
    const plain = /^([\w.+*-]+)@([\w.*-]+)$/.exec(word)
    if (plain === null) return "***@***"
    const [, local = "", domain = ""] = plain
    return `${local.slice(0, 1)}***@${domain.slice(0, 1)}***${suffixGet(domain)}`
  })
}

function suffixGet(domain: string): string {
  const dot = domain.lastIndexOf(".")
  return dot === -1 ? "" : domain.slice(dot)
}
