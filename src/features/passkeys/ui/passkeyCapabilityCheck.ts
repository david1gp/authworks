export function passkeyCapabilityCheck(): boolean {
  return (
    typeof globalThis.PublicKeyCredential !== "undefined" &&
    typeof globalThis.navigator?.credentials?.get === "function"
  )
}
