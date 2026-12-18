import { expect, test } from "bun:test"
import { resultErrorCodedCreate } from "../../platform/errors/resultErrorCodedCreate.js"
import { productionBootstrapApiContextCreate } from "./productionBootstrapApiContextCreate.js"

test("a successful bootstrap leaves the route API ready", () => {
  const api = productionBootstrapApiContextCreate(undefined, () => undefined)
  expect(api.content).toBe("ready")
  expect(api.errorDetail).toBeUndefined()
})

test("a failed signed-in user read becomes a route error with its code and request id", () => {
  const failure = resultErrorCodedCreate("productionUserMeGet", "The server returned HTTP 500.", "platform.internal", {
    requestId: "req-bootstrap-0001",
    status: 500,
  })
  failure.statusCode = 500
  let retried = 0
  const api = productionBootstrapApiContextCreate(failure, () => {
    retried += 1
  })

  expect(api.content).toBe("error")
  expect(api.errorMessage).toBe("The server returned HTTP 500.")
  expect(api.errorDetail).toEqual({
    code: "platform.internal",
    message: "The server returned HTTP 500.",
    requestId: "req-bootstrap-0001",
    status: 500,
  })
  api.retry()
  expect(retried).toBe(1)
})
