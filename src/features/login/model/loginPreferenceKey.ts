export function loginPreferenceKey(organizationId: string): string {
  return `authworks:login:preference:v1:${organizationId}`
}
