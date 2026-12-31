import { type ComponentProps } from "@solidjs/web"
import { omit } from "solid-js"
import { classMerge } from "#ui/utils/classMerge.js"

export interface BlackBulletPointProps extends ComponentProps<"span"> {}

export function BlackBulletPoint(p: BlackBulletPointProps) {
  const rest = omit(p, "class")
  return (
    <span
      class={classMerge(
        "inline-block size-1 shrink-0 rounded-full bg-current",
        "mt-2 mr-1.5",
        "text-black dark:text-white",
        p.class,
      )}
      aria-hidden="true"
      {...rest}
    />
  )
}
