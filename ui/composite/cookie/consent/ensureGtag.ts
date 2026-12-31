export function ensureGtag(): void {
  if (typeof window === "undefined") return

  window.dataLayer = window.dataLayer ?? []
  window.gtag =
    window.gtag ??
    function gtag() {
      // eslint-disable-next-line prefer-rest-params -- required by the gtag.js contract
      window.dataLayer?.push(arguments)
    }
}
