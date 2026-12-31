import { type Result } from "#result"
import { resultCreate } from "../errors/resultCreate.js"
import { resultErrorCodedCreate as resultErrorCreate } from "../errors/resultErrorCodedCreate.js"

export function systemSecretProductionValidate(systemSecret: string | undefined): Result<string> {
  const op = "systemSecretProductionValidate"
  if (systemSecret === undefined || systemSecret.trim().length === 0)
    return resultErrorCreate(
      op,
      "Production requires AUTHWORKS_SYSTEM_SECRET for password login and registration rate limiting.",
      "platform.configuration-invalid",
    )
  return resultCreate(systemSecret)
}
