import type { ResultErr } from "#result"
import type { ProductionApiContextValue } from "./productionApiContextValue.js"
import { productionErrorDetailGet } from "./productionErrorDetailGet.js"

/**
 * The route API state after the bootstrap reads. A failed read of the signed-in user (anything but a 401, which the
 * session guard already handles) is a page-wide load error that carries the code and request id; `retry` reloads the app.
 */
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
