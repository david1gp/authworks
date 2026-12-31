const challengeIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function loginEmailOtpChallengeIdSelect(challengeId: string | null | undefined): string | undefined {
  if (challengeId === null || challengeId === undefined) return undefined
  return challengeIdPattern.test(challengeId) ? challengeId : undefined
}
