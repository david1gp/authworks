import * as v from "valibot"

export function adminActivityDemoAccessPermits(search: string): boolean {
  return !v.safeParse(v.picklist(["member", "guest"]), new URLSearchParams(search).get("as")).success
}
