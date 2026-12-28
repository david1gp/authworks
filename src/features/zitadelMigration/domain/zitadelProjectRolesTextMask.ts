/** Masks every email address in a text, keeping the first character of the local part and of the domain. */
export function zitadelProjectRolesTextMask(value: string): string {
  return value.replace(
    /([^\s@<>()"']+)@([^\s@<>()"']+)/g,
    (_match, local: string, domain: string) => `${local.slice(0, 1)}***@${domain.slice(0, 1)}***${suffixGet(domain)}`,
  )
}

function suffixGet(domain: string): string {
  const dot = domain.lastIndexOf(".")
  return dot === -1 ? "" : domain.slice(dot)
}
