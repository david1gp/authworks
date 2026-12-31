export function authenticatedSignInAgainNavigate(): void {
  if (typeof window === "undefined") return
  const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`
  window.location.href = `/login?return_to=${encodeURIComponent(returnTo)}`
}
