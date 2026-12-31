import type { OrganizationBranding } from "../../features/organizations/public/organizationBrandingSchema.js"

export function organizationBrandingIconUrlSelect(branding: OrganizationBranding | undefined): string | undefined {
  return (
    branding?.light.icon?.url ??
    branding?.light.iconUrl ??
    branding?.dark.icon?.url ??
    branding?.dark.iconUrl ??
    branding?.light.logo?.url ??
    branding?.light.logoUrl ??
    branding?.dark.logo?.url ??
    branding?.dark.logoUrl
  )
}
