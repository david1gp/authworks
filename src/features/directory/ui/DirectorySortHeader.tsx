import { mdiArrowDown } from "@adaptive-ds/mdi/mdiArrowDown.js"
import { mdiArrowUp } from "@adaptive-ds/mdi/mdiArrowUp.js"
import { Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { TableHead } from "#ui/table/Table.jsx"
import type { AuthenticatedDataTableSort } from "../../../ui/authenticated/authenticatedDataTableSort.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"

/** A table header cell that toggles server-side sorting on `sortKey` and exposes `aria-sort`. */
export function DirectorySortHeader(props: {
  readonly label: string
  readonly onSortChange: (sort: AuthenticatedDataTableSort) => void
  readonly sort: AuthenticatedDataTableSort
  readonly sortKey: string
}) {
  const active = () => props.sort.key === props.sortKey
  return (
    <TableHead
      aria-sort={!active() ? "none" : props.sort.direction === "asc" ? "ascending" : "descending"}
      class={authenticatedTableClasses.head}
      scope="col"
    >
      <button
        aria-label={messageTranslate("ui.authenticated.sortBy", { column: props.label })}
        class="inline-flex items-center gap-1 rounded-sm font-medium hover:text-foreground"
        onClick={() =>
          props.onSortChange({
            direction: active() && props.sort.direction === "asc" ? "desc" : "asc",
            key: props.sortKey,
          })
        }
        type="button"
      >
        <span>{props.label}</span>
        <Show when={active()}>
          <Icon aria-hidden="true" class="size-3.5" path={props.sort.direction === "asc" ? mdiArrowUp : mdiArrowDown} />
        </Show>
      </button>
    </TableHead>
  )
}
