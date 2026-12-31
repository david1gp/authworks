import { type JSX } from "@solidjs/web"

export function AuthenticatedRecordList(props: { readonly children: JSX.Element; readonly label: string }) {
  return (
    <ul aria-label={props.label} class="divide-y divide-line-subtle md:hidden">
      {props.children}
    </ul>
  )
}
