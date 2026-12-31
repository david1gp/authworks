import { For } from "solid-js"

export function OidcAdminUriList(props: { readonly uris: readonly string[]; readonly wrap?: boolean }) {
  return (
    <ul class="grid min-w-0 gap-0.5">
      <For each={props.uris}>
        {(uri) => (
          <li
            class={`min-w-0 font-mono text-xs text-muted-foreground ${props.wrap ? "break-all" : "truncate"}`}
            title={uri}
          >
            {uri}
          </li>
        )}
      </For>
    </ul>
  )
}
