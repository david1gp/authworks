import { type ComponentProps } from "@solidjs/web"
import { omit } from "solid-js"

export function authenticatedInputStateCreate(props: ComponentProps<"input">) {
  const local = props
  const rest = omit(props, "class")
  return { local, rest }
}
