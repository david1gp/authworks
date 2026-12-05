import { createSignalObject } from "#ui/utils/createSignalObject.js"

/**
 * Decides whether a page refetch keeps its last-good content on screen.
 *
 * A refetch keeps content only when the content currently shown belongs to the same identity (the same
 * organization, project, user, or list screen). Any other load shows the full loading state, so a different
 * record never shows the previous one, and an empty or not-found state is never shown while loading.
 */
export function productionPageReloadStateCreate() {
  const reloading = createSignalObject(false)
  let shownIdentity: string | undefined
  let latestAttempt = 0

  return {
    reloading: reloading.get,
    /** True when the content on screen belongs to `identity`. */
    shows: (identity: string) => shownIdentity === identity,
    /** Marks `identity` as the content on screen, for example when it was restored from the in-memory page store. */
    show: (identity: string) => {
      shownIdentity = identity
    },
    /**
     * Call at the start of a load. `shownContent` is true when the page currently shows content (not loading or
     * error). When `keepContent` is true the caller must leave its status untouched so the content stays visible.
     */
    start: (identity: string, shownContent: boolean) => {
      latestAttempt += 1
      const attempt = latestAttempt
      const keepContent = shownContent && shownIdentity === identity
      reloading.set(keepContent)
      return {
        keepContent,
        /**
         * False once a newer load has started. Call after every `await` before writing content, status, or errors, so a
         * slow earlier load can never overwrite the content of a newer one.
         */
        isCurrent: () => attempt === latestAttempt,
        /** Call once the load settles. `hasContent` is true when the page now shows content for `identity`. */
        finish: (hasContent: boolean) => {
          // A newer load superseded this one; its own finish decides the state.
          if (attempt !== latestAttempt) return
          shownIdentity = hasContent ? identity : undefined
          reloading.set(false)
        },
      }
    },
  }
}
