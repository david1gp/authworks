import { For, Show } from "solid-js"

/** Segments up to this length (`1 pending`, `7 backup codes remaining`) never break internally. */
const shortSegmentLength = 24

/**
 * The one read-only facts line of a summary tile. Segments are separated by a middle dot and short segments
 * never break internally (`1 pending` stays whole); a longer one (an email address, a list of names) wraps
 * inside the tile instead of running under the action button.
 */
export function AccountPanelFacts(props: { readonly facts: readonly string[] }) {
  return (
    <p class="m-0 min-w-0 text-sm text-muted-foreground" data-account-facts>
      <For each={props.facts}>
        {(fact, index) => (
          <>
            <span class={fact.length <= shortSegmentLength ? "whitespace-nowrap" : "break-words"}>{fact}</span>
            <Show when={index() < props.facts.length - 1}>
              <span aria-hidden="true"> · </span>
            </Show>
          </>
        )}
      </For>
    </p>
  )
}
