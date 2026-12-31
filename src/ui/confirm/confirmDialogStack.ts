import { createSignal } from "solid-js"

const [count, countSet] = createSignal(0)

export const confirmDialogStack = {
  active: () => count() > 0,
  enter: () => {
    countSet((current) => current + 1)
    return () => {
      countSet((current) => current - 1)
    }
  },
}
