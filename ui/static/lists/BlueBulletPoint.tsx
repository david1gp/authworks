import { type ComponentProps } from "@solidjs/web"
import { omit } from "solid-js"
import { classesTextLink } from "#ui/classes/classesTextLink.js"
import { classMerge } from "#ui/utils/classMerge.js"

export interface BlueBulletPointProps extends ComponentProps<"span"> {}

export function BlueBulletPoint(p: BlueBulletPointProps) {
  const rest = omit(p, "class")
  return (
    <span
      class={classMerge("inline-block size-1 shrink-0 rounded-full bg-current", "mr-1 mt-2", classesTextLink, p.class)}
      aria-hidden="true"
      {...rest}
    />
  )
}
