type RegistrationVerification = {
  readonly registrationVerifiedAt: number | null
  readonly registrationVerificationMethod: string | null
}

/** Registration verification of an imported user, given its current destination row and imported email state. */
export function zitadelMigrationUserRegistrationVerificationResolve(
  current: RegistrationVerification | null,
  emailVerifiedAt: number | null,
): RegistrationVerification {
  const registrationVerifiedAt = current?.registrationVerifiedAt ?? null
  const registrationVerificationMethod = current?.registrationVerificationMethod ?? null
  if (registrationVerificationMethod === "email" && emailVerifiedAt === null)
    return { registrationVerifiedAt: null, registrationVerificationMethod: null }
  if (registrationVerifiedAt === null && registrationVerificationMethod === null && emailVerifiedAt !== null)
    return { registrationVerifiedAt: emailVerifiedAt, registrationVerificationMethod: "email" }
  return { registrationVerifiedAt, registrationVerificationMethod }
}
