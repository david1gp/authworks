import { type JSX } from "@solidjs/web"

export type AuthenticatedDataTableColumn<T> = {
  readonly key: string
  readonly header: string
  readonly cell: (row: T) => JSX.Element
  readonly class?: string
  readonly sortKey?: string
  readonly align?: "start" | "end"
}
