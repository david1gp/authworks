import { Icon } from "#ui/static/icon/Icon.jsx"
import { classMerge } from "#ui/utils/classMerge.js"
import { authenticatedThemeCycleStateCreate } from "./authenticatedThemeCycleStateCreate.js"

/**
 * Compact single button that cycles System → Light → Dark. It is the small-screen counterpart of
 * `AuthenticatedThemeToggle` and, unlike the vendored `ThemeButton`, never re-runs `themeInit`, so the
 * saved preference (default System) is the only source of truth.
 */
export function AuthenticatedThemeCycleButton(props: { readonly class?: string }) {
  const state = authenticatedThemeCycleStateCreate()
  return (
    <button
      aria-label={state.label()}
      class={classMerge(
        "grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface text-accent transition-colors hover:bg-surface-hover",
        props.class,
      )}
      onClick={state.cycle}
      title={state.label()}
      type="button"
    >
      <Icon class="size-4 fill-current" path={state.icon()} />
    </button>
  )
}
