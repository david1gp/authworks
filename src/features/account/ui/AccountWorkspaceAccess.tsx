import { type JSX } from "@solidjs/web"

/** Organization access and application consents sit side by side from `xl` and stack below it. */
export function AccountWorkspaceAccess(props: { readonly children: JSX.Element }) {
  return <div class="grid min-w-0 items-start gap-3 xl:grid-cols-2 [&>*]:min-w-0">{props.children}</div>
}
