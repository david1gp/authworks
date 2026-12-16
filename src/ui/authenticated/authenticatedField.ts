import { type JSX } from "@solidjs/web"

/** One label/value pair rendered by the dense authenticated field list. */
export type AuthenticatedField = {
  /** Renders the value in a monospace, breakable style for identifiers and technical values. */
  readonly identifier?: boolean
  readonly label: string
  readonly value: JSX.Element
  /** Spans two columns (the full row when only one fits) instead of a single column. */
  readonly wide?: boolean
}
