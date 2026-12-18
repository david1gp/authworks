import * as v from "valibot"

export const productionErrorDetailValueSchema = v.object({
  code: v.optional(v.string()),
  message: v.string(),
  requestId: v.optional(v.string()),
  status: v.optional(v.number()),
})

export type ProductionErrorDetailValue = v.InferOutput<typeof productionErrorDetailValueSchema>
