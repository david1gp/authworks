import { type JSX } from "@solidjs/web"

/** Stacks settings rows with even spacing inside a card or section. */
export function AuthenticatedSettingsList(props: { readonly children: JSX.Element }) {
  return <div class="grid min-w-0 gap-4">{props.children}</div>
}
