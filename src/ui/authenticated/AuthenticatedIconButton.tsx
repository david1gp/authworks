import { Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { authenticatedButtonClassGet } from "./authenticatedButtonClassGet.js"
import { authenticatedIconButtonToneClasses } from "./authenticatedIconButtonToneClasses.js"

/**
 * Compact icon-only control (`size-9`, `size-8` in compact density) whose accessible name and tooltip are the
 * same `label`. Renders an `<a>` when `href` is set. Pair the `danger` tone with `AuthenticatedConfirmDialog`.
 */
export function AuthenticatedIconButton(props: {
  readonly class?: string
  readonly controls?: string
  readonly disabled?: boolean
  readonly expanded?: boolean
  readonly href?: string
  readonly icon: string
  readonly iconClass?: string
  readonly label: string
  readonly onClick?: () => void
  readonly ref?: (element: HTMLElement) => void
  readonly tone?: keyof typeof authenticatedIconButtonToneClasses
}) {
  const classes = () =>
    authenticatedButtonClassGet(
      "ghost",
      "md",
      true,
      authenticatedIconButtonToneClasses[props.tone ?? "default"],
      props.class,
    )
  return (
    <Show
      when={props.href === undefined}
      fallback={
        <a aria-label={props.label} class={classes()} href={props.href} ref={props.ref} title={props.label}>
          <Icon aria-hidden="true" class={props.iconClass ?? "size-4"} path={props.icon} />
        </a>
      }
    >
      <button
        aria-controls={props.controls}
        aria-expanded={props.expanded === undefined ? undefined : props.expanded ? "true" : "false"}
        aria-label={props.label}
        class={classes()}
        disabled={props.disabled}
        onClick={() => props.onClick?.()}
        ref={props.ref}
        title={props.label}
        type="button"
      >
        <Icon aria-hidden="true" class={props.iconClass ?? "size-4"} path={props.icon} />
      </button>
    </Show>
  )
}
