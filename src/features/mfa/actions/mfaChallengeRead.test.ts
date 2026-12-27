import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { storageDatabaseOpen } from "../../../platform/storage/storageDatabaseOpen.js"
import { platformTestkitCreate } from "../../../platform/testkit/platformTestkitCreate.js"
import { passwordEmailVerify } from "../../passwords/actions/passwordEmailVerify.js"
import { passwordRegister } from "../../passwords/actions/passwordRegister.js"
import { realmCreate } from "../../realms/actions/realmCreate.js"
import { realmSystemContextCreate } from "../../realms/domain/realmSystemContextCreate.js"
import { realmTenantContextCreate } from "../../realms/domain/realmTenantContextCreate.js"
import { mfaTotpCodeCreate } from "../domain/mfaTotpCodeCreate.js"
import { mfaChallengeRead } from "./mfaChallengeRead.js"
import { mfaLoginChallengeStart } from "./mfaLoginChallengeStart.js"
import { mfaRecoveryCodesGenerate } from "./mfaRecoveryCodesGenerate.js"
import { mfaTotpEnrollmentConfirm } from "./mfaTotpEnrollmentConfirm.js"
import { mfaTotpEnrollmentStart } from "./mfaTotpEnrollmentStart.js"

test("reading a login challenge reports enrolled factors plus unused recovery codes, and nothing for a bad token", async () => {
  const directory = await mkdtemp(join(tmpdir(), "authworks-mfa-challenge-read-"))
  const testkit = platformTestkitCreate()
  const opened = storageDatabaseOpen(join(directory, "authworks.sqlite"), testkit.runtime)
  if (!opened.success) throw new Error(opened.errorMessage)
  const database = opened.data
  try {
    const realm = realmCreate({
      context: realmSystemContextCreate("system"),
      database,
      input: { domain: "read.example.com", name: "read" },
    })
    if (!realm.success) throw new Error(realm.errorMessage)
    const realmId = realm.data.realm.id
    const context = realmTenantContextCreate(realmId, "anonymous")
    let verification = ""
    passwordRegister({
      context,
      database,
      input: { email: "read@example.com", password: "Correct Horse 12", profile: {}, userName: "read" },
      onVerificationToken: (delivery) => {
        verification = delivery.token
      },
      realmId,
    })
    const verified = passwordEmailVerify({ context, database, input: { token: verification }, realmId })
    if (!verified.success) throw new Error(verified.errorMessage)
    const userId = verified.data.user.id
    const encryptionSecret = "challenge-read-secret"
    const enrollment = mfaTotpEnrollmentStart({
      database,
      encryptionSecret,
      realmId,
      runtime: testkit.runtime,
      userId,
    })
    if (!enrollment.success) throw new Error(enrollment.errorMessage)
    const code = mfaTotpCodeCreate(enrollment.data.secret, Math.floor(testkit.runtime.now() / 30_000))
    if (!code.success) throw new Error(code.errorMessage)
    const confirmed = mfaTotpEnrollmentConfirm({
      database,
      encryptionSecret,
      input: { code: code.data, enrollmentId: enrollment.data.enrollment.id },
      realmId,
      runtime: testkit.runtime,
      userId,
    })
    if (!confirmed.success) throw new Error(confirmed.errorMessage)
    const start = () => {
      const started = mfaLoginChallengeStart({
        database,
        policyDatabase: database,
        primaryAuthenticationMethod: "external_identity",
        purpose: "login",
        realmId,
        userId,
      })
      if (!started.success) throw new Error(started.errorMessage)
      return mfaChallengeRead({ database, realmId, token: started.data.token })
    }

    const withoutCodes = start()
    expect(withoutCodes.success && withoutCodes.data.challenge.availableFactors).not.toContain("recovery_code")
    expect(withoutCodes.success && withoutCodes.data.challenge.availableFactors).toContain("totp")
    expect(withoutCodes.success && withoutCodes.data.challenge.availableFactors).not.toContain("passkey")

    const codes = mfaRecoveryCodesGenerate({ database, realmId, runtime: testkit.runtime, userId })
    if (!codes.success) throw new Error(codes.errorMessage)
    const withCodes = start()
    expect(withCodes.success && withCodes.data.challenge.availableFactors?.at(-1)).toBe("recovery_code")

    expect(mfaChallengeRead({ database, realmId, token: "x".repeat(43) })).toMatchObject({
      code: "mfa.invalid",
      success: false,
    })
  } finally {
    database.close()
    await rm(directory, { force: true, recursive: true })
  }
})
