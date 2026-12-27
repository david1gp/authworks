import { type JSX } from "@solidjs/web"
import { Show } from "solid-js"

/**
 * Compact sticky page header (`min-h-11`): title, optional eyebrow, description and meta, and right-aligned
 * actions. It bleeds to the content edges of the shell main (`authenticated-page-bleed`) and docks below
 * the mobile top bar; page content below it keeps the shell gutter. Use `AuthenticatedPageToolbar` for a
 * search/filter row underneath.
 */
export function AuthenticatedPageHeader(props: {
  readonly actions?: JSX.Element
  /** Shown inline from `xl`; also available as the tooltip so narrow screens do not lose it. */
  readonly description?: string
  readonly eyebrow?: string
  readonly meta?: JSX.Element
  readonly title: string
}) {
  return (
    <header class="authenticated-page-bleed sticky top-[var(--shell-header-top,0px)] z-10 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-background py-1.5">
      {/* A header with status badges wraps its actions below rather than squeezing the title away. */}
      <div
        class={`flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 ${props.meta ? "flex-[1_1_10rem]" : "flex-1"}`}
        title={props.description}
      >
        <Show when={props.eyebrow}>
          {(eyebrow) => <span class="shrink-0 text-xs font-medium text-accent">{eyebrow()}</span>}
        </Show>
        <h1 class="m-0 min-w-0 truncate text-sm font-semibold lg:text-base">{props.title}</h1>
        <Show when={props.meta}>
          {(meta) => (
            <span class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {meta()}
            </span>
          )}
        </Show>
        <Show when={props.description}>
          {(description) => (
            <span class="hidden min-w-0 truncate text-xs text-muted-foreground xl:block">{description()}</span>
          )}
        </Show>
      </div>
      <Show when={props.actions}>
        {(actions) => <div class="ms-auto flex shrink-0 flex-wrap items-center gap-2">{actions()}</div>}
      </Show>
    </header>
  )
}
