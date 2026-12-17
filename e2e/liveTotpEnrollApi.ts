import { mfaTotpEnrollmentConfirmResponseSchema } from "../src/features/mfa/public/mfaTotpEnrollmentConfirmResponseSchema.js"
import { mfaTotpEnrollmentStartResponseSchema } from "../src/features/mfa/public/mfaTotpEnrollmentStartResponseSchema.js"
import { liveTotpCodeCreate } from "./liveTotpCodeCreate.js"
import type { LiveUserFixture } from "./liveUserFixtureCreate.js"
import type { E2eWorkflowContext } from "./workflows/shared/e2eWorkflowContextCreate.js"

/**
 * Enrolls and confirms an authenticator for the fixture user through the account API (password session,
 * default policy) and returns the secret plus the time step the confirmation consumed.
 */
export async function liveTotpEnrollApi(
  context: E2eWorkflowContext,
  user: LiveUserFixture,
): Promise<{ readonly secret: string; readonly step: number }> {
  const session = await context.api.login(user.realmId, user.userName, user.password)
  const realmPath = `/realms/${encodeURIComponent(user.realmId)}`
  const started = await context.api.authenticatedJson(
    session,
    "POST",
    `${realmPath}/mfa/totp/enroll`,
    {},
    mfaTotpEnrollmentStartResponseSchema,
    "liveTotpEnrollApi.start",
  )
  const { code, step } = liveTotpCodeCreate(started.secret)
  await context.api.authenticatedJson(
    session,
    "POST",
    `${realmPath}/mfa/totp/confirm`,
    { code, enrollmentId: started.enrollment.id },
    mfaTotpEnrollmentConfirmResponseSchema,
    "liveTotpEnrollApi.confirm",
  )
  return { secret: started.secret, step }
}
