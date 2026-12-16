import type * as v from "valibot"

// One contract test file per fixture group: test/e2eHarness/e2eMockContract<Group>.test.ts.
export type E2eRouteFixture = {
  readonly name: string
  readonly method: string
  readonly serverRoute: string
  readonly body: unknown
  readonly responseSchema: v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>
}
