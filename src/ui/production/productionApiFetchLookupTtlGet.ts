import { productionApiFetchLookupPatterns } from "./productionApiFetchLookupPatterns.js"

const lookupTtlMs = 60_000
const otherTtlMs = 2_000

export function productionApiFetchLookupTtlGet(pathname: string): number {
  return productionApiFetchLookupPatterns.some((pattern) => pattern.test(pathname)) ? lookupTtlMs : otherTtlMs
}
