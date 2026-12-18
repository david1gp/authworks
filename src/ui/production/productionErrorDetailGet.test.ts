import { expect, test } from "bun:test"
import { resultErrorCodedCreate } from "../../platform/errors/resultErrorCodedCreate.js"
import { productionErrorDetailGet } from "./productionErrorDetailGet.js"

test("error detail carries message, code, request id and status from a Result", () => {
  const result = resultErrorCodedCreate("userDelete", "The account could not be deleted.", "platform.http", {
    requestId: "request-abc-123",
    status: 409,
  })
  result.statusCode = 409

  expect(productionErrorDetailGet(result)).toEqual({
    code: "platform.http",
    message: "The account could not be deleted.",
    requestId: "request-abc-123",
    status: 409,
  })
})

test("error detail omits fields a Result does not have", () => {
  const result = resultErrorCodedCreate("userDelete", "Plain failure.", "platform.unreachable")
  expect(productionErrorDetailGet(result)).toEqual({
    code: "platform.unreachable",
    message: "Plain failure.",
    requestId: undefined,
  })
})
