import { type JSX } from "@solidjs/web"

export function AuthenticatedSettingsList(props: { readonly children: JSX.Element }) {
  return <div class="grid min-w-0 gap-4">{props.children}</div>
}
