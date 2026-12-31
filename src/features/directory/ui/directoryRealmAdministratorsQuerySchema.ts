import * as v from "valibot"

const dialogSchema = v.picklist(["add-admin"])

export const directoryRealmAdministratorsQuerySchema = v.strictObject({
  dialog: v.optional(dialogSchema),
  q: v.optional(v.pipe(v.string(), v.maxLength(200))),
})

export type DirectoryRealmAdministratorsQuery = v.InferOutput<typeof directoryRealmAdministratorsQuerySchema>

export function directoryRealmAdministratorsQueryParse(search: string): DirectoryRealmAdministratorsQuery {
  const params = new URLSearchParams(search)
  const parsed = v.safeParse(directoryRealmAdministratorsQuerySchema, {
    dialog: params.get("dialog") ?? undefined,
    q: params.get("q") ?? undefined,
  })
  return parsed.success ? parsed.output : {}
}

export function directoryRealmAdministratorsAddDialogOpenGet(search: string): boolean {
  return directoryRealmAdministratorsQueryParse(search).dialog === "add-admin"
}
