import * as v from "valibot"

const sectionSchema = v.optional(v.picklist(["general", "branding", "sign-in", "domains"]), "general")

export function organizationConfigurationSectionSelect(section: string | undefined) {
  const parsed = v.safeParse(sectionSchema, section)
  return parsed.success ? parsed.output : "general"
}
