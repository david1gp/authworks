import * as v from "valibot"

export const e2eTargetSchema = v.picklist(["production", "local"])

export type E2eTarget = v.InferOutput<typeof e2eTargetSchema>
