import { productionApiFetchReset } from "./productionApiFetchReset.js"

/**
 * Drops every reusable production GET when the tab becomes visible again, so a lookup cached in a background tab
 * is never shown after the user returns to a stale page.
 */
export function productionApiFetchVisibilityClearInstall(target: EventTarget & { visibilityState: string }): void {
  target.addEventListener("visibilitychange", () => {
    if (target.visibilityState === "visible") productionApiFetchReset()
  })
}
