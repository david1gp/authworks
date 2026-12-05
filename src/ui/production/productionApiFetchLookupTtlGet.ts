import { productionApiFetchLookupPatterns } from "./productionApiFetchLookupPatterns.js"

/** Lookup responses change rarely; they may be reused across client navigation for this long. */
const lookupTtlMs = 60_000
/** Every other production GET only collapses duplicates from one page load. */
const otherTtlMs = 2_000

/** Reuse window for a production GET, chosen by its pathname. */
export function productionApiFetchLookupTtlGet(pathname: string): number {
  return productionApiFetchLookupPatterns.some((pattern) => pattern.test(pathname)) ? lookupTtlMs : otherTtlMs
}
