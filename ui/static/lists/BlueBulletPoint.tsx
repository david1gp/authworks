import { omit } from "solid-js"
import { classesTextLink } from "#ui/classes/classesTextLink.js"
import { classMerge } from "#ui/utils/classMerge.js"
import { type ComponentProps } from "@solidjs/web"

export interface BlueBulletPointProps extends ComponentProps<"span"> {}

/** A single blue link-colored bullet dot marker. */
export function BlueBulletPoint(p: BlueBulletPointProps) {
  const rest = omit(p, "class")
  return (
    <span
      class={classMerge(
        "inline-block size-1.5 shrink-0 rounded-full bg-current", // dot
        "mr-1 mt-1.5", // spacing
        classesTextLink,
        p.class,
      )}
      aria-hidden="true"
      {...rest}
    />
  )
}
