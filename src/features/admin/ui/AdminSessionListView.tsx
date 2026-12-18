import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { Show } from "solid-js"
import { AuthenticatedCopyableId } from "../../../ui/authenticated/AuthenticatedCopyableId.js"
import { AuthenticatedCopyReveal } from "../../../ui/authenticated/AuthenticatedCopyReveal.js"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedPageToolbar } from "../../../ui/authenticated/AuthenticatedPageToolbar.js"
import { AuthenticatedPagination } from "../../../ui/authenticated/AuthenticatedPagination.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorDetail } from "../../../ui/production/ProductionErrorDetail.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { Session } from "../../sessions/public/sessionSchema.js"
import { sessionDeviceLabelGet } from "../../sessions/ui/sessionDeviceLabelGet.js"
import type { adminPageStateCreate } from "./adminPageStateCreate.js"
import { adminViewStatusPanelState } from "./adminViewStatusPanelState.js"

const subjectNameGet = (session: Session): string =>
  session.subjectDisplayName || session.subjectEmail || session.subjectId

const locationGet = (session: Session): string =>
  [session.device.region, session.device.countryCode].filter(Boolean).join(", ") || "—"

/** Realm sessions as one dense table: person and device, network, activity, and a guarded revoke per row. */
export function AdminSessionListView(props: { readonly state: ReturnType<typeof adminPageStateCreate> }) {
  const columns = (): AuthenticatedDataTableColumn<Session>[] => [
    {
      cell: (session) => (
        <span class="grid min-w-0">
          <span
            class="truncate font-medium"
            title={[session.subjectDisplayName, session.subjectEmail, session.subjectId].filter(Boolean).join(" · ")}
          >
            {subjectNameGet(session)}
          </span>
          <Show when={session.subjectDisplayName && session.subjectEmail}>
            <span class="truncate text-xs text-muted-foreground">{session.subjectEmail}</span>
          </Show>
        </span>
      ),
      header: messageTranslate("admin.organizations.memberships.user"),
      key: "subject",
    },
    {
      cell: (session) => <span class="whitespace-nowrap">{sessionDeviceLabelGet(session.device)}</span>,
      header: messageTranslate("admin.redesign.device"),
      key: "device",
    },
    {
      cell: (session) => (
        <span class="font-mono text-xs" title={locationGet(session)}>
          {session.device.ipAddress || "—"}
        </span>
      ),
      header: messageTranslate("admin.redesign.ip"),
      key: "ip",
    },
    {
      cell: (session) => <span class="whitespace-nowrap">{locationGet(session)}</span>,
      header: messageTranslate("admin.users.sessions.location"),
      key: "location",
    },
    {
      cell: (session) => <AuthenticatedRelativeTime value={session.lastUsedAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("login.chooser.lastUsed"),
      key: "last-used",
    },
    {
      cell: (session) => <AuthenticatedRelativeTime value={session.expiresAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.sessions.expires"),
      key: "expires",
    },
    {
      cell: (session) => (
        <AuthenticatedCopyReveal>
          <AuthenticatedCopyableId label={messageTranslate("admin.sessions.id")} value={session.id} />
        </AuthenticatedCopyReveal>
      ),
      header: messageTranslate("admin.sessions.id"),
      key: "id",
    },
    {
      align: "end",
      cell: (session) => (
        <span data-entity-id={session.id}>
          <AuthenticatedIconButton
            disabled={props.state.pendingId() !== undefined}
            icon={mdiCancel}
            label={messageTranslate("common.revoke")}
            onClick={() => void props.state.sessionRevoke(session.userId ?? session.subjectId, session.id)}
            tone="danger"
          />
        </span>
      ),
      class: "w-0 whitespace-nowrap",
      header: messageTranslate("admin.redesign.actions"),
      key: "actions",
    },
  ]

  return (
    <section aria-label={messageTranslate("shell.nav.sessions")} class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <AuthenticatedPageHeader
        meta={
          <span>
            {props.state.sessions().length} {messageTranslate("admin.redesign.sessionsOnThisPage")}
          </span>
        }
        title={messageTranslate("shell.nav.sessions")}
      />
      <AuthenticatedPageToolbar label={messageTranslate("shell.nav.sessions")}>
        <AuthenticatedInput
          aria-label={messageTranslate("admin.redesign.searchSessions")}
          class="w-full sm:w-72"
          onInput={(event) => props.state.sessionSearchInput(event.currentTarget.value)}
          placeholder={messageTranslate("admin.redesign.searchSessions")}
          type="search"
          value={props.state.sessionSearch()}
        />
      </AuthenticatedPageToolbar>
      <Show when={props.state.notice()}>{(notice) => <AuthenticatedNotice message={notice()} />}</Show>
      <Show when={props.state.actionRefusal()}>{(refusal) => <ProductionErrorDetail detail={refusal()} />}</Show>
      <Show
        when={props.state.status() === "ready"}
        fallback={
          <ProductionStatePanel
            detail={
              props.state.status() === "permission-denied"
                ? messageTranslate("admin.common.permission")
                : props.state.error()
            }
            onRetry={props.state.status() === "error" ? props.state.reload : undefined}
            state={adminViewStatusPanelState(props.state.status())}
            title={
              props.state.status() === "empty"
                ? props.state.sessionSearch().trim().length > 0
                  ? messageTranslate("admin.redesign.noSessionsMatchYourSearch")
                  : messageTranslate("account.sessions.empty")
                : undefined
            }
          />
        }
      >
        <ProductionReloadRegion reloading={props.state.reloading()}>
          <AuthenticatedSection>
            <AuthenticatedDataTable
              bare
              caption={messageTranslate("shell.nav.sessions")}
              columns={columns()}
              rowKey={(session) => session.id}
              rows={props.state.sessions()}
            />
            <AuthenticatedPagination
              nextAvailable={props.state.hasNextPage()}
              onNext={props.state.pageNext}
              onPrevious={props.state.pagePrevious}
              previousAvailable={props.state.hasPreviousPage()}
            />
          </AuthenticatedSection>
        </ProductionReloadRegion>
      </Show>
      <Show when={props.state.status() === "empty"}>
        <AuthenticatedPagination
          nextAvailable={props.state.hasNextPage()}
          onNext={props.state.pageNext}
          onPrevious={props.state.pagePrevious}
          previousAvailable={props.state.hasPreviousPage()}
        />
      </Show>
    </section>
  )
}
