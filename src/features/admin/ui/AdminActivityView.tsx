import { Show } from "solid-js"
import { CodeBlock } from "#ui/static/code/CodeBlock.jsx"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import { adminActivityViewStateCreate } from "./adminActivityViewStateCreate.js"

type ActivityState = ReturnType<typeof adminActivityViewStateCreate>
type ActivityRow = ReturnType<ActivityState["rows"]>[number]

/** Dense audit-activity table: time, event with an expandable redacted payload, subject, and actor. */
export function AdminActivityView(props: Parameters<typeof adminActivityViewStateCreate>[0]) {
  const state = adminActivityViewStateCreate(props)
  const columns: readonly AuthenticatedDataTableColumn<ActivityRow>[] = [
    {
      key: "occurred",
      get header() {
        return messageTranslate("admin.events.occurred")
      },
      class: "w-0 whitespace-nowrap text-muted-foreground",
      cell: (row) => <AuthenticatedRelativeTime value={row.datetime} />,
    },
    {
      key: "event",
      get header() {
        return messageTranslate("admin.events.type")
      },
      cell: (row) => (
        <div class="min-w-0">
          <p class="m-0 break-words font-medium">{row.label}</p>
          <details class="min-w-0 text-xs">
            <summary class="w-fit cursor-pointer rounded-control text-accent focus-visible:outline-2 focus-visible:outline-accent">
              {messageTranslate("admin.events.show")}
            </summary>
            <p class="my-2 text-muted-foreground">{messageTranslate("admin.events.redactionNotice")}</p>
            <div class="max-h-80 w-[min(36rem,calc(100vw-4rem))] overflow-auto">
              <CodeBlock data={row.details} />
            </div>
          </details>
        </div>
      ),
    },
    {
      key: "subject",
      get header() {
        return messageTranslate("admin.events.aggregate")
      },
      class: "whitespace-nowrap",
      cell: (row) => <AuthenticatedChip label={row.subject} />,
    },
    {
      key: "actor",
      get header() {
        return messageTranslate("admin.events.actor")
      },
      class: "whitespace-nowrap text-muted-foreground",
      cell: (row) => <span title={row.actorId}>{row.actor}</span>,
    },
  ]

  return (
    <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        eyebrow={state.scope()}
        meta={<span class="truncate">{state.contextLabel()}</span>}
        title={messageTranslate("shell.nav.activity")}
      />
      <div aria-busy={state.status() === "loading" ? "true" : "false"} aria-live="polite">
        <ProductionReloadRegion reloading={state.reloading()}>
          <Show
            when={state.status() === "ready"}
            fallback={
              <ProductionStatePanel
                compact
                detail={state.panelDetail()}
                onRetry={state.status() === "error" ? state.retry : undefined}
                state={state.panelState()}
              />
            }
          >
            <div class="overflow-hidden rounded-panel border border-line bg-background">
              <AuthenticatedDataTable
                bare
                caption={messageTranslate("shell.nav.activity")}
                columns={columns}
                rowKey={(row) => row.id}
                rows={state.rows()}
              />
              <AuthenticatedPagination
                nextAvailable={state.status() !== "loading" && state.hasNextPage()}
                onNext={state.pageNext}
                onPrevious={state.pagePrevious}
                previousAvailable={state.status() !== "loading" && state.hasPreviousPage()}
                summary={state.count()}
              />
            </div>
          </Show>
        </ProductionReloadRegion>
      </div>
    </div>
  )
}
