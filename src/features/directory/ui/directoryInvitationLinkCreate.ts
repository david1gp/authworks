export function directoryInvitationLinkCreate(origin: string, token: string, demo: boolean): string {
  const url = new URL(demo ? "/demo/invitations/accept" : "/invitations/accept", origin)
  url.searchParams.set("token", token)
  return url.toString()
}
