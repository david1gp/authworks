import { type JSX } from "@solidjs/web"
import { classMerge } from "#ui/utils/classMerge.js"

export function AuthenticatedSettingsGrid(props: { readonly children: JSX.Element; readonly class?: string }) {
  return (
    <div
      class={classMerge(
        "@container grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))] gap-3 [&>*]:min-w-0",
        props.class,
      )}
    >
      {props.children}
    </div>
  )
}
