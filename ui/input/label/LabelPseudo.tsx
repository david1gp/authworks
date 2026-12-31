import { type ComponentProps } from "@solidjs/web"
import { type Component, omit } from "solid-js"
import { classesLabel } from "#ui/input/label/classesLabel.js"
import { classMerge } from "#ui/utils/classMerge.js"

export const LabelPseudo: Component<ComponentProps<"span">> = (p) => {
  const rest = omit(p, "class")
  return <span class={classMerge(classesLabel, p.class)} {...rest} />
}
