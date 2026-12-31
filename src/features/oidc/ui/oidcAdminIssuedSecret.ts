export type OidcAdminIssuedSecret = {
  readonly clientId: string
  readonly clientName: string
  readonly kind: "created" | "rotated"
  readonly secret: string
}
