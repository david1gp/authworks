import type { Element as JSXElement } from "solid-js"
import { For } from "solid-js"
import { Toast } from "#ui/interactive/toast/Toast.jsx"
import { toasterState } from "#ui/interactive/toast/toasterState.js"
import { classArr } from "#ui/utils/classArr.js"
import type { MayHaveClass } from "#ui/utils/MayHaveClass.js"

const log = false
export function Toaster(p: MayHaveClass): JSXElement {
  return (
    <ul
      class={classArr(
        "fixed z-100 bottom-0 top-auto sm:right-0",
        "print:hidden",
        "p-4",
        "flex flex-col gap-4",
        "max-h-screen",
        p.class,
      )}
    >
      <For each={toasterState.get().toasts} keyed={(t) => t.id}>
        {(t) => <Toast {...t()} />}
      </For>
    </ul>
  )
}
