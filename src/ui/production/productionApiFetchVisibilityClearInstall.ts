import { productionApiFetchReset } from "./productionApiFetchReset.js"

export function productionApiFetchVisibilityClearInstall(target: EventTarget & { visibilityState: string }): void {
  target.addEventListener("visibilitychange", () => {
    if (target.visibilityState === "visible") productionApiFetchReset()
  })
}
