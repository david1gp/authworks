import { expect, test } from "bun:test"
import * as v from "valibot"
import { resultErrorDetailsParse } from "../../src/platform/errors/resultErrorDetailsParse.js"
import type { HttpApiErrorReportEntry } from "../../src/platform/http/HttpApiErrorReportEntry.js"
import { httpApiClientGetRequest } from "../../src/platform/http/httpApiClientGetRequest.js"
import { httpApiClientRequest } from "../../src/platform/http/httpApiClientRequest.js"
import { httpApiErrorSink } from "../../src/platform/http/httpApiErrorSink.js"

type RequestOptions = Parameters<typeof httpApiClientRequest<{ value: string }>>[0]
const callClient = (options: Omit<RequestOptions, "init"> & { readonly init?: RequestInit }) =>
  httpApiClientRequest({ init: {}, ...options })

const schema = v.object({ value: v.string() })
const requestIdPattern = /^[A-Za-z0-9._-]{8,128}$/
const serverError = {
  error: { code: "platform.internal", message: "Stored failure", requestId: undefined },
}

function sentRequestId(request: Request | undefined): string {
  const requestId = request?.headers.get("x-request-id")
  if (requestId === null || requestId === undefined) throw new Error("x-request-id was not sent")
  return requestId
}

test("every request sends a valid x-request-id and keeps a valid caller-supplied one", async () => {
  const seen: Request[] = []
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    seen.push(new Request(input, init))
    return Response.json({ value: "ok" })
  }
  await callClient({ baseUrl: "https://identity.example.test", fetch, op: "a", path: "/a", schema })
  await callClient({
    baseUrl: "https://identity.example.test",
    fetch,
    init: { headers: { "x-request-id": "caller-request-1" } },
    op: "b",
    path: "/b",
    schema,
  })
  await httpApiClientGetRequest({ baseUrl: "https://identity.example.test", fetch, op: "c", path: "/c", schema })

  const [first, second, third] = seen.map((request) => request.headers.get("x-request-id"))
  expect(first).toMatch(requestIdPattern)
  expect(first).not.toBe(second)
  expect(second).toBe("caller-request-1")
  expect(third).toMatch(requestIdPattern)
})

test("error results fall back to the sent request id when the response carries none", async () => {
  let request: Request | undefined
  const result = await callClient({
    baseUrl: "https://identity.example.test",
    fetch: async (input, init) => {
      request = new Request(input, init)
      return Response.json(serverError, { status: 500 })
    },
    op: "userMeGet",
    path: "/me",
    schema,
  })

  expect(result.success).toBe(false)
  if (result.success) return
  expect(resultErrorDetailsParse(result)?.requestId).toBe(sentRequestId(request))
  expect(result.statusCode).toBe(500)
})

test("non-JSON error responses and unreadable success responses also carry the sent request id", async () => {
  let request: Request | undefined
  const plain = await httpApiClientGetRequest({
    baseUrl: "https://identity.example.test",
    fetch: async (input, init) => {
      request = new Request(input, init)
      return new Response("<html>", { status: 502 })
    },
    op: "resourceGet",
    path: "/resource",
    schema,
  })
  expect(plain.success).toBe(false)
  if (!plain.success) expect(resultErrorDetailsParse(plain)?.requestId).toBe(sentRequestId(request))

  const invalid = await callClient({
    baseUrl: "https://identity.example.test",
    fetch: async (input, init) => {
      request = new Request(input, init)
      return Response.json({ unexpected: true })
    },
    op: "resourceGet",
    path: "/resource",
    schema,
  })
  expect(invalid.success).toBe(false)
  if (!invalid.success) {
    expect(invalid.code).toBe("platform.invalid-response")
    expect(resultErrorDetailsParse(invalid)?.requestId).toBe(sentRequestId(request))
  }
})

test("network failures carry the sent request id so the console line still has one", async () => {
  let request: Request | undefined
  const result = await callClient({
    baseUrl: "https://identity.example.test",
    fetch: async (input, init) => {
      request = new Request(input, init)
      throw new TypeError("network down")
    },
    op: "userMeGet",
    path: "/me",
    schema,
  })

  expect(result.success).toBe(false)
  if (result.success) return
  expect(result.code).toBe("platform.unreachable")
  expect(resultErrorDetailsParse(result)?.requestId).toBe(sentRequestId(request))
})

test("each failed Result is reported once with id, code, status and redacted path, never bodies", async () => {
  const reports: HttpApiErrorReportEntry[] = []
  httpApiErrorSink.current = (report) => reports.push(report)
  try {
    const fetch = async () =>
      Response.json({ error: { code: "platform.internal", message: "secret-body-text" } }, { status: 500 })
    await callClient({
      baseUrl: "https://identity.example.test",
      fetch,
      init: { method: "POST" },
      op: "userMeUpdate",
      path: "/realms/realm-one/users/user-1?token=query-token",
      schema,
    })
    await httpApiClientGetRequest({
      baseUrl: "https://identity.example.test",
      fetch,
      op: "resourceGet",
      path: "/resource",
      schema,
    })
    await callClient({
      baseUrl: "https://identity.example.test",
      fetch: async () => Response.json({ unexpected: true }),
      op: "resourceGet",
      path: "/resource",
      schema,
    })
  } finally {
    httpApiErrorSink.current = undefined
  }

  expect(reports).toHaveLength(3)
  expect(reports[0]).toMatchObject({
    code: "platform.internal",
    method: "POST",
    op: "userMeUpdate",
    status: 500,
  })
  expect(reports[0]?.requestId).toMatch(requestIdPattern)
  expect(reports[0]?.path).not.toContain("realm-one")
  expect(reports[0]?.path).not.toContain("query-token")
  expect(reports[1]?.method).toBe("GET")
  expect(reports[2]?.code).toBe("platform.invalid-response")
  expect(JSON.stringify(reports)).not.toContain("secret-body-text")
})

test("without an installed sink the client does not log or throw", async () => {
  httpApiErrorSink.current = undefined
  const result = await callClient({
    baseUrl: "https://identity.example.test",
    fetch: async () => Response.json({ error: { code: "platform.internal", message: "x" } }, { status: 500 }),
    op: "userMeGet",
    path: "/me",
    schema,
  })
  expect(result.success).toBe(false)
})
