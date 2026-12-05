import type { userApiClientCreate } from "../../users/client/userApiClientCreate.js"

type UserMeGet = ReturnType<typeof userApiClientCreate>["userMeGet"]

/**
 * Shares one pending `/me` read between the account states that mount together (profile and security).
 * `/me` is `no-store`, so the production fetch reuse cannot collapse it; this only joins reads that are still in
 * flight and never reuses a settled response. Calls with conditional-read options always go straight through.
 */
export function accountUserMeGetShareCreate(userMeGet: UserMeGet): UserMeGet {
  let pending: ReturnType<UserMeGet> | undefined
  return (realmId, getOptions) => {
    if (getOptions !== undefined) return userMeGet(realmId, getOptions)
    if (pending !== undefined) return pending
    const request = userMeGet(realmId)
    pending = request
    const release = () => {
      if (pending === request) pending = undefined
    }
    request.then(release, release)
    return request
  }
}
