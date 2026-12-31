import type { userApiClientCreate } from "../../users/client/userApiClientCreate.js"

type UserMeGet = ReturnType<typeof userApiClientCreate>["userMeGet"]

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
