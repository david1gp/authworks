import { omit } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"
import { type ComponentProps } from "@solidjs/web"

export interface BlackBulletPointProps extends ComponentProps<"span"> {}

/** A single black bullet dot marker. */
export function BlackBulletPoint(p: BlackBulletPointProps) {
  const rest = omit(p, "class")
  return (
    <span
      class={classMerge(
        "inline-block size-1.5 shrink-0 rounded-full bg-current", // dot
        "mt-1.5 mr-1.5", // spacing
        "text-black dark:text-white", // color
        p.class,
      )}
      aria-hidden="true"
      {...rest}
    />
  )
}
