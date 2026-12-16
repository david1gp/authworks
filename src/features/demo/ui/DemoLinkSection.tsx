import { For, Show } from "solid-js"

export type DemoLink = { readonly detail?: string; readonly href: string; readonly label: string }

/** A small section label over an auto-fill grid of compact link cards. */
export function DemoLinkSection(props: {
  readonly id: string
  readonly links: readonly DemoLink[]
  readonly title: string
}) {
  return (
    <section aria-labelledby={props.id} class="min-w-0">
      <h2 class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground" id={props.id}>
        {props.title}
      </h2>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-2">
        <For each={props.links}>
          {(link) => (
            <li class="min-w-0">
              <a
                class="block min-w-0 rounded-control border border-border-subtle bg-background px-3 py-2 text-sm hover:border-border-strong hover:bg-hover"
                href={link.href}
              >
                <span class="block truncate">{link.label}</span>
                <Show when={link.detail}>
                  {(detail) => <span class="block truncate font-mono text-xs text-muted-foreground">{detail()}</span>}
                </Show>
              </a>
            </li>
          )}
        </For>
      </ul>
    </section>
  )
}
