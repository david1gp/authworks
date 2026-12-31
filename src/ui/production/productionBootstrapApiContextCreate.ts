import type { ResultErr } from "#result"
import type { ProductionApiContextValue } from "./productionApiContextValue.js"
import { productionErrorDetailGet } from "./productionErrorDetailGet.js"

export function productionBootstrapApiContextCreate(
  userFailure: ResultErr | undefined,
  retry: () => void,
): ProductionApiContextValue {
  if (userFailure === undefined) return { content: "ready", retry: () => undefined }
  return {
    content: "error",
    errorDetail: productionErrorDetailGet(userFailure),
    errorMessage: userFailure.errorMessage,
    retry,
  }
}
