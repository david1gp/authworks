import { productionNavigationItemActive } from "./productionNavigationItemActive.js"

export function productionNavigationActiveHrefSelect(hrefs: readonly string[], pathname: string): string | undefined {
  let best: string | undefined
  for (const href of hrefs) {
    if (!productionNavigationItemActive(href, pathname)) continue
    if (best === undefined || href.length > best.length) best = href
  }
  return best
}
