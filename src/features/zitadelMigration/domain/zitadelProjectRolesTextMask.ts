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
