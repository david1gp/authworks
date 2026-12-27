import { type Result } from "#result"
import { resultCreate } from "../../../platform/errors/resultCreate.js"
import { resultErrorCodedCreate } from "../../../platform/errors/resultErrorCodedCreate.js"

export function zitadelMigrationOrganizationMappingParse(
  entries: readonly string[],
): Result<Readonly<Record<string, string>>> {
  const mapping: Record<string, string> = {}
  for (const entry of entries) {
    const [sourceId, destinationId, ...rest] = entry.split("=")
    if (!sourceId || !destinationId || rest.length > 0 || Object.hasOwn(mapping, sourceId))
      return resultErrorCodedCreate(
        "zitadelMigrationOrganizationMappingParse",
        "Organization mappings must be unique zitadelOrgId=authworksOrgId pairs.",
        "zitadel-migration.organization-mapping-invalid",
      )
    mapping[sourceId] = destinationId
  }
  return resultCreate(mapping)
}
