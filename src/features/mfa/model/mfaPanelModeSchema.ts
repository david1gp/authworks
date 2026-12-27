import * as v from "valibot"

export const mfaPanelModeSchema = v.picklist([
  "enroll",
  "expired",
  "loading",
  "none",
  "optional",
  "passkey-unsupported",
  "satisfied",
  "select",
  "unavailable",
])

export type MfaPanelMode = v.InferOutput<typeof mfaPanelModeSchema>
