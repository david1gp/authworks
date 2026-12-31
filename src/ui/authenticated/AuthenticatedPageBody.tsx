import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

export function AuthenticatedPageBody(props: { readonly children: JSX.Element; readonly class?: string }) {
  return <div class={classMerge("grid min-w-0 gap-5 compact:gap-3 [&>*]:min-w-0", props.class)}>{props.children}</div>
}
