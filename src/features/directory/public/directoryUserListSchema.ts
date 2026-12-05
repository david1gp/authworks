import * as v from "valibot"
import { listQuerySchema } from "../../../platform/http/listQuerySchema.js"
import { listResponseSchemaCreate } from "../../../platform/http/listResponseSchemaCreate.js"
import { organizationRoleIdSchema } from "../../organizations/public/organizationRoleIdSchema.js"
import { userStateSchema } from "../../users/public/userStateSchema.js"
import { directoryEntrySchema } from "./directoryEntrySchema.js"
import { directoryOrganizationUserSummarySchema } from "./directoryOrganizationUserSummarySchema.js"

const directorySortBySchema = v.picklist(["createdAt", "lastSignInAt", "userName"])

/** Companion data the organization users list can add to its page: `summary` is the `/users/summary` payload. */
export const directoryUserListIncludeSchema = v.picklist(["summary"])

export const directoryUserListQuerySchema = v.strictObject({
  ...listQuerySchema.entries,
  emailVerified: v.optional(v.boolean()),
  include: v.optional(directoryUserListIncludeSchema),
  includeDeleted: v.optional(v.boolean()),
  role: v.optional(organizationRoleIdSchema),
  sortBy: v.optional(directorySortBySchema),
  state: v.optional(userStateSchema),
  team: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(64))),
})

export const directoryUserListResponseSchema = listResponseSchemaCreate(directoryEntrySchema)

/** Organization list response; `summary` is present only when the request asked `include=summary`. */
export const directoryOrganizationUserListResponseSchema = v.strictObject({
  ...directoryUserListResponseSchema.entries,
  summary: v.optional(directoryOrganizationUserSummarySchema),
})

export type DirectoryUserListQuery = v.InferOutput<typeof directoryUserListQuerySchema>
export type DirectoryUserListResponse = v.InferOutput<typeof directoryUserListResponseSchema>
export type DirectoryOrganizationUserListResponse = v.InferOutput<typeof directoryOrganizationUserListResponseSchema>
