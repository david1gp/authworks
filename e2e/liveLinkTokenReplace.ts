/** Returns the mail link with its `token` query parameter replaced, or removed when `token` is undefined. */
export function liveLinkTokenReplace(link: string, token: string | undefined): string {
  const url = new URL(link)
  if (token === undefined) url.searchParams.delete("token")
  else url.searchParams.set("token", token)
  return url.toString()
}
