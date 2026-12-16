/** Only the stored value `"1"` means collapsed; everything else (missing, garbage) is expanded. */
export function authenticatedSidebarCollapsedParse(raw: string | null | undefined): boolean {
  return raw === "1"
}
