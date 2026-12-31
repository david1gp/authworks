import { For, Show } from "solid-js"

const shortSegmentLength = 24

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
