import { omit } from "solid-js"
import { classesTextLink } from "#ui/classes/classesTextLink.js"
import type { LinkTextProps } from "#ui/interactive/link/LinkTextProps.jsx"
import { classMerge } from "#ui/utils/classMerge.js"

function TextAnchor(p: LinkTextProps) {
  const rest = omit(p, "class")
  return <a class={classMerge(classesTextLink, "no-underline hover:underline", "break-all", p.class)} {...rest} />
}

export function LinkTextInternal(props: LinkTextProps & { to: string }) {
  return <TextAnchor {...omit(props, "to")} href={props.to} />
}

export function LinkTextExternal(p: LinkTextProps & { href: string }) {
  return <TextAnchor {...p} />
}
