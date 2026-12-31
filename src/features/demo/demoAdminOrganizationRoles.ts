import type { OrganizationRole } from "../organizations/public/organizationRoleSchema.js"

export const demoAdminOrganizationRoles: OrganizationRole[] = [
  { id: "owner", name: "Owner" },
  { id: "admin", name: "Administrator" },
  { id: "member", name: "Member" },
  { id: "guest", name: "Guest" },
] satisfies OrganizationRole[]
