import { mdiHistory } from "@adaptive-ds/mdi/mdiHistory.js"
import { mdiLogout } from "@adaptive-ds/mdi/mdiLogout.js"
import { Show } from "solid-js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ImpersonationAdminBanner } from "./ImpersonationAdminBanner.js"
import { ImpersonationAdminRefusalNotice } from "./ImpersonationAdminRefusalNotice.js"
import { ImpersonationAdminStartForm } from "./ImpersonationAdminStartForm.js"
import { ImpersonationAdminStateBoundary } from "./ImpersonationAdminStateBoundary.js"
import type { ImpersonationAdminSession } from "./impersonationAdminAdapter.js"
import type { ImpersonationAdminPageState } from "./impersonationAdminPageStateCreate.js"
import { impersonationAdminRemainingFormat } from "./impersonationAdminRemainingFormat.js"

/** The single stateless view shared by the production and demo impersonation adapters. */
export function ImpersonationAdminView(props: {
  readonly basePath: string
  readonly state: ImpersonationAdminPageState
}) {
  const state = props.state
  const sessionColumns: readonly AuthenticatedDataTableColumn<ImpersonationAdminSession>[] = [
    {
      key: "actor",
      get header() {
        return messageTranslate("admin.impersonation.actor")
      },
      cell: (session) => <span class="font-medium">{session.actorLabel}</span>,
    },
    {
      key: "subject",
      get header() {
        return messageTranslate("admin.impersonation.subject")
      },
      cell: (session) => <span class="font-medium">{session.subjectLabel}</span>,
    },
    {
      key: "remaining",
      get header() {
        return messageTranslate("admin.impersonation.remaining")
      },
      class: "tabular-nums whitespace-nowrap",
      cell: () => impersonationAdminRemainingFormat(state.remainingSeconds()),
    },
    {
      key: "started",
      get header() {
        return messageTranslate("admin.impersonation.startedAt")
      },
      class: "whitespace-nowrap text-muted-foreground",
      cell: (session) => <AuthenticatedRelativeTime value={session.startedAt} />,
    },
    {
      key: "expires",
      get header() {
        return messageTranslate("admin.impersonation.expires")
      },
      class: "whitespace-nowrap text-muted-foreground",
      cell: (session) => <AuthenticatedRelativeTime value={session.expiresAt} />,
    },
    {
      key: "reason",
      get header() {
        return messageTranslate("admin.impersonation.reason")
      },
      class: "max-w-[32ch] truncate text-muted-foreground",
      cell: (session) => <span title={session.reason}>{session.reason ?? ""}</span>,
    },
    {
      key: "actions",
      get header() {
        return messageTranslate("admin.redesign.actions")
      },
      class: authenticatedTableClasses.action,
      cell: () => (
        <span class="inline-flex items-center gap-0.5">
          <AuthenticatedIconButton
            href={state.eventsHref(props.basePath)}
            icon={mdiHistory}
            label={messageTranslate("admin.impersonation.auditLink")}
          />
          <AuthenticatedIconButton
            disabled={state.pendingId() !== undefined}
            icon={mdiLogout}
            label={messageTranslate("admin.impersonation.end")}
            onClick={() => void state.impersonationEnd()}
            tone="danger"
          />
        </span>
      ),
    },
  ]

  return (
    <section aria-label={messageTranslate("admin.impersonation.title")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        description={messageTranslate("admin.impersonation.description")}
        title={messageTranslate("admin.impersonation.title")}
      />
      {/* The banner stays visible in every guarded state, so an active session is never hidden. */}
      <Show when={state.active()}>
        {(session) => (
          <ImpersonationAdminBanner
            eventsHref={state.eventsHref(props.basePath)}
            onEnd={() => void state.impersonationEnd()}
            pending={state.pendingId() !== undefined}
            remainingSeconds={state.remainingSeconds()}
            session={session()}
          />
        )}
      </Show>

      <Show when={state.notice()}>{(notice) => <AuthenticatedNotice message={notice()} />}</Show>
      <Show when={state.actionErrorGet()}>{(detail) => <ImpersonationAdminRefusalNotice detail={detail()} />}</Show>

      <ImpersonationAdminStateBoundary
        error={state.error()}
        onRetry={state.reload}
        reloading={state.reloading()}
        status={state.status()}
      >
        <Show
          when={state.active()}
          fallback={
            <AuthenticatedSection padded title={messageTranslate("admin.impersonation.start")}>
              <ImpersonationAdminStartForm state={state} />
            </AuthenticatedSection>
          }
        >
          {(session) => (
            <AuthenticatedSection title={messageTranslate("admin.impersonation.activeTitle")}>
              <AuthenticatedDataTable
                bare
                caption={messageTranslate("admin.impersonation.activeTitle")}
                columns={sessionColumns}
                rowKey={(row) => row.sessionId}
                rows={[session()]}
              />
            </AuthenticatedSection>
          )}
        </Show>
      </ImpersonationAdminStateBoundary>
    </section>
  )
}
