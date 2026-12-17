const challengeIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Accepts only the server-issued email OTP challenge id (a UUID) carried by the emailed sign-in link. */
export function loginEmailOtpChallengeIdSelect(challengeId: string | null | undefined): string | undefined {
  if (challengeId === null || challengeId === undefined) return undefined
  return challengeIdPattern.test(challengeId) ? challengeId : undefined
}
