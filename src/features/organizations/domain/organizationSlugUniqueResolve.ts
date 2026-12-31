import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"

export function organizationSlugUniqueResolve(
  base: string,
  slugTaken: (slug: string) => Result<boolean>,
): Result<string> {
  const op = "organizationSlugUniqueResolve"
  let candidate = base
  let counter = 2
  for (;;) {
    const taken = slugTaken(candidate)
    if (!taken.success) return taken
    if (!taken.data) return resultCreate(candidate)
    const suffix = `-${counter}`
    if (suffix.length >= 64)
      return resultErrorCodedCreate(op, "The organization slug is invalid.", "organizations.invalid")
    candidate = `${base.slice(0, 64 - suffix.length).replace(/-+$/, "")}${suffix}`
    counter += 1
  }
}
