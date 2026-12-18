import type { ProductionErrorDetailValue } from "./productionErrorDetailValueSchema.js"

export type ProductionApiContextValue = {
  readonly content: "empty" | "error" | "loading" | "ready"
  readonly errorDetail?: ProductionErrorDetailValue
  readonly errorMessage?: string
  readonly retry: () => void
}
