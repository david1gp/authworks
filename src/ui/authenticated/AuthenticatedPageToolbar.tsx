import { type JSX } from "@solidjs/web"

/**
 * Full-bleed filter row below `AuthenticatedPageHeader` for search, filters and view switches. It spans the
 * content width between hairlines; inputs inside shrink to the row on narrow screens.
 */
export function AuthenticatedPageToolbar(props: { readonly children: JSX.Element; readonly label: string }) {
  return (
    <div
      aria-label={props.label}
      class="authenticated-page-bleed flex flex-wrap items-center gap-2 border-b py-2 [&_input[type=search]]:w-full sm:[&_input[type=search]]:w-auto"
      role="toolbar"
    >
      {props.children}
    </div>
  )
}
