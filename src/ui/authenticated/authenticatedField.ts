import { type JSX } from "@solidjs/web"

export type AuthenticatedField = {
  readonly identifier?: boolean
  readonly label: string
  readonly value: JSX.Element
  readonly wide?: boolean
}
