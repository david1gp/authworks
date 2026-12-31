import { loginReturnPathSelect } from "./loginReturnPathSelect.js"

export function loginInteractionResumeUrlCreate(handle: string, returnTo: string | null | undefined): string {
  const base = `/oauth2/authorize?interaction=${encodeURIComponent(handle)}`
  if (returnTo === null || returnTo === undefined || returnTo.length === 0) return base
  return `${base}&return_to=${encodeURIComponent(loginReturnPathSelect(returnTo, "/account"))}`
}
