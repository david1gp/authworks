import { createSignalObject } from "#ui/utils/createSignalObject.js"

export function productionPageReloadStateCreate() {
  const reloading = createSignalObject(false)
  let shownIdentity: string | undefined
  let latestAttempt = 0

  return {
    reloading: reloading.get,
    shows: (identity: string) => shownIdentity === identity,
    show: (identity: string) => {
      shownIdentity = identity
    },
    start: (identity: string, shownContent: boolean) => {
      latestAttempt += 1
      const attempt = latestAttempt
      const keepContent = shownContent && shownIdentity === identity
      reloading.set(keepContent)
      return {
        keepContent,
        isCurrent: () => attempt === latestAttempt,
        finish: (hasContent: boolean) => {
          if (attempt !== latestAttempt) return
          shownIdentity = hasContent ? identity : undefined
          reloading.set(false)
        },
      }
    },
  }
}
