export function authenticatedTabHrefBuild(options: {
  readonly defaultTab: string
  readonly pathname: string
  readonly search: string
  readonly tab: string
}): string {
  const params = new URLSearchParams(options.search)
  if (options.tab === options.defaultTab) params.delete("tab")
  else params.set("tab", options.tab)
  const encoded = params.toString()
  return `${options.pathname}${encoded.length === 0 ? "" : `?${encoded}`}`
}
