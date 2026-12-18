import { mdiCellphone } from "@adaptive-ds/mdi/mdiCellphone.js"
import { mdiDeleteOutline } from "@adaptive-ds/mdi/mdiDeleteOutline.js"
import { mdiEmailOutline } from "@adaptive-ds/mdi/mdiEmailOutline.js"
import { mdiFingerprint } from "@adaptive-ds/mdi/mdiFingerprint.js"
import { mdiKeyVariant } from "@adaptive-ds/mdi/mdiKeyVariant.js"
import { mdiLogoutVariant } from "@adaptive-ds/mdi/mdiLogoutVariant.js"
import { mdiMonitorCellphone } from "@adaptive-ds/mdi/mdiMonitorCellphone.js"
import { mdiTwoFactorAuthentication } from "@adaptive-ds/mdi/mdiTwoFactorAuthentication.js"
import { For, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { AuthenticatedDataTable } from "../../../ui/authenticated/AuthenticatedDataTable.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSkeleton } from "../../../ui/authenticated/AuthenticatedSkeleton.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import type { AuthenticatedDataTableColumn } from "../../../ui/authenticated/authenticatedDataTableColumn.js"
import type { AuthenticatedStatusTone } from "../../../ui/authenticated/authenticatedStatusTone.js"
import { authenticatedTableClasses } from "../../../ui/authenticated/authenticatedTableClasses.js"
import { localeDateFormat } from "../../../ui/i18n/model/localeDateFormat.js"
import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import type { Session } from "../../sessions/public/sessionSchema.js"
import { sessionDeviceLabelGet } from "../../sessions/ui/sessionDeviceLabelGet.js"
import type { UserAuthenticationMethods } from "../../users/public/userAuthenticationMethodsSchema.js"
import type { DirectoryUserProfileViewState } from "./DirectoryUserProfileView.js"
import type { DirectoryUserProfilePageState } from "./directoryUserProfilePageStateCreate.js"

const sessionMethodKeys = {
  bootstrap_admin: "admin.signIn.title",
  email_otp: "login.chooser.emailOtpLabel",
  external_identity: "admin.organizations.policy.externalIdentity",
  impersonation: "admin.impersonation.title",
  passkey: "login.chooser.passkeyLabel",
  password: "login.chooser.passwordLabel",
  recovery_code: "login.mfa.recoveryCode",
  totp: "login.mfa.totp",
  whatsapp_otp: "login.chooser.emailOtpLabel",
} as const satisfies Record<string, string>

/** Resolves the session method label without throwing on unknown future methods. */
function sessionMethodMessageKeyGet(method: string): MessageKey {
  return ((sessionMethodKeys as Record<string, MessageKey>)[method] ?? "login.chooser.passwordLabel") as MessageKey
}

type MethodRow = {
  readonly action?: { readonly label: string; readonly run: () => void }
  readonly detail?: string
  readonly icon: string
  readonly id: string
  readonly statusLabel: string
  readonly statusTone: AuthenticatedStatusTone
  readonly title: string
}

function methodRowsCreate(methods: UserAuthenticationMethods, page: DirectoryUserProfilePageState): MethodRow[] {
  const canReset = page.permissionsGet().activate
  const configured = (value: boolean) =>
    value ? messageTranslate("account.status.configured") : messageTranslate("account.status.notConfigured")
  const rows: MethodRow[] = [
    {
      icon: mdiKeyVariant,
      id: "password",
      statusLabel: configured(methods.password.available),
      statusTone: methods.password.available ? "success" : "neutral",
      title: messageTranslate("login.chooser.passwordLabel"),
    },
    {
      icon: mdiEmailOutline,
      id: "email-otp",
      statusLabel: methods.emailOtp.available
        ? messageTranslate("account.status.available")
        : messageTranslate("account.status.notConfigured"),
      statusTone: methods.emailOtp.available ? "success" : "neutral",
      title: messageTranslate("account.factors.emailOtp"),
    },
  ]
  const totpDetail = methods.totp.enrollments
    .map((enrollment) =>
      messageTranslate("admin.users.authentication.totpMetadata", {
        confirmed:
          enrollment.confirmedAt === null
            ? messageTranslate("admin.users.authentication.pending")
            : localeDateFormat(enrollment.confirmedAt, { dateStyle: "medium", timeStyle: "short" }),
        label: enrollment.label,
      }),
    )
    .join(" · ")
  rows.push({
    ...(canReset && methods.totp.enrolled
      ? { action: { label: messageTranslate("admin.userProfile.totpRemove"), run: () => void page.totpRemove() } }
      : {}),
    ...(totpDetail.length > 0 ? { detail: totpDetail } : {}),
    icon: mdiTwoFactorAuthentication,
    id: "totp",
    statusLabel: configured(methods.totp.enrolled),
    statusTone: methods.totp.enrolled ? "success" : "neutral",
    title: messageTranslate("account.factors.totp"),
  })
  const passkeyStatus = messageTranslate("account.factors.passkeyCount", {
    count: methods.passkeys.credentials.length,
  })
  if (methods.passkeys.credentials.length === 0)
    rows.push({
      icon: mdiFingerprint,
      id: "passkeys",
      statusLabel: passkeyStatus,
      statusTone: "neutral",
      title: messageTranslate("account.factors.passkeys"),
    })
  for (const credential of methods.passkeys.credentials)
    rows.push({
      ...(canReset
        ? {
            action: {
              label: messageTranslate("admin.userProfile.passkeyRevoke"),
              run: () => void page.passkeyRevoke(credential.id),
            },
          }
        : {}),
      detail: messageTranslate("admin.users.authentication.passkeyMetadata", {
        created: localeDateFormat(credential.createdAt, { dateStyle: "medium" }),
        deviceType: credential.deviceType,
        lastUsed:
          credential.lastUsedAt === null
            ? messageTranslate("admin.users.authentication.neverUsed")
            : localeDateFormat(credential.lastUsedAt, { dateStyle: "medium", timeStyle: "short" }),
      }),
      icon: mdiFingerprint,
      id: `passkey:${credential.id}`,
      statusLabel: passkeyStatus,
      statusTone: "success",
      title: messageTranslate("account.factors.passkeys"),
    })
  const generatedAt = methods.recoveryCodes.generatedAt
  rows.push({
    ...(canReset && methods.recoveryCodes.available
      ? {
          action: {
            label: messageTranslate("admin.userProfile.recoveryCodesInvalidate"),
            run: () => void page.recoveryCodesInvalidate(),
          },
        }
      : {}),
    ...(generatedAt
      ? {
          detail: messageTranslate("admin.users.authentication.generated", {
            date: localeDateFormat(generatedAt, { dateStyle: "medium", timeStyle: "short" }),
          }),
        }
      : {}),
    icon: mdiCellphone,
    id: "recovery-codes",
    statusLabel: methods.recoveryCodes.available
      ? messageTranslate("admin.users.authentication.recoveryCount", { count: methods.recoveryCodes.remaining })
      : messageTranslate("account.status.notConfigured"),
    statusTone: methods.recoveryCodes.available ? "success" : "neutral",
    title: messageTranslate("admin.users.authentication.recoveryCodes"),
  })
  return rows
}

function sessionLocationGet(session: Session): string {
  return [session.device.region, session.device.countryCode].filter((part) => part).join(", ")
}

function AuthenticationMethodsTable(props: {
  readonly methods: UserAuthenticationMethods
  readonly page: DirectoryUserProfilePageState
}) {
  const columns = (): readonly AuthenticatedDataTableColumn<MethodRow>[] => [
    {
      cell: (row) => (
        <span class="inline-flex items-center gap-2 font-medium">
          <Icon aria-hidden="true" class="size-4 shrink-0 text-muted-foreground" path={row.icon} />
          {row.title}
        </span>
      ),
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.sessions.method"),
      key: "method",
    },
    {
      cell: (row) => <AuthenticatedStatus label={row.statusLabel} tone={row.statusTone} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.directoryStatus"),
      key: "status",
    },
    {
      cell: (row) => <span class="text-muted-foreground">{row.detail ?? ""}</span>,
      class: "min-w-[14rem]",
      header: messageTranslate("admin.userProfile.methodDetails"),
      key: "detail",
    },
    {
      align: "end",
      cell: (row) => (
        <Show when={row.action}>
          {(action) => (
            <AuthenticatedIconButton
              disabled={props.page.pendingIdGet() !== undefined}
              icon={mdiDeleteOutline}
              label={action().label}
              onClick={action().run}
              tone="danger"
            />
          )}
        </Show>
      ),
      class: authenticatedTableClasses.action,
      header: messageTranslate("admin.redesign.actions"),
      key: "actions",
    },
  ]
  return (
    <AuthenticatedDataTable
      bare
      caption={messageTranslate("admin.userProfile.authTitle")}
      columns={columns()}
      rowKey={(row) => row.id}
      rows={methodRowsCreate(props.methods, props.page)}
    />
  )
}

function SessionsTable(props: { readonly page: DirectoryUserProfilePageState }) {
  const columns = (): readonly AuthenticatedDataTableColumn<Session>[] => [
    {
      cell: (session) => (
        <span class="inline-flex items-center gap-2">
          <Icon aria-hidden="true" class="size-4 shrink-0 text-muted-foreground" path={mdiMonitorCellphone} />
          <span class="font-medium">{sessionDeviceLabelGet(session.device)}</span>
          <Show when={session.current}>
            <AuthenticatedStatus label={messageTranslate("account.sessions.current")} tone="success" />
          </Show>
        </span>
      ),
      class: "whitespace-nowrap",
      header: messageTranslate("admin.redesign.device"),
      key: "device",
    },
    {
      cell: (session) => <span>{messageTranslate(sessionMethodMessageKeyGet(session.authenticationMethod))}</span>,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.sessions.method"),
      key: "method",
    },
    {
      cell: (session) => <AuthenticatedRelativeTime value={session.lastUsedAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.sessions.lastUsed"),
      key: "lastUsed",
    },
    {
      cell: (session) => <AuthenticatedRelativeTime value={session.createdAt} />,
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.sessions.created"),
      key: "created",
    },
    {
      cell: (session) => (
        <span class="inline-flex flex-wrap items-center gap-x-2 text-muted-foreground">
          <Show when={session.device.ipAddress}>{(ipAddress) => <span class="font-mono">{ipAddress()}</span>}</Show>
          <span>{sessionLocationGet(session)}</span>
        </span>
      ),
      class: "whitespace-nowrap",
      header: messageTranslate("admin.users.sessions.location"),
      key: "location",
    },
    ...(props.page.permissionsGet().activate
      ? [
          {
            align: "end" as const,
            cell: (session: Session) => (
              <AuthenticatedIconButton
                disabled={props.page.pendingIdGet() !== undefined}
                icon={mdiLogoutVariant}
                label={messageTranslate("admin.userProfile.sessionsRevoke")}
                onClick={() => void props.page.sessionRevoke(session.id)}
                tone="danger"
              />
            ),
            class: authenticatedTableClasses.action,
            header: messageTranslate("admin.redesign.actions"),
            key: "actions",
          },
        ]
      : []),
  ]
  return (
    <AuthenticatedDataTable
      bare
      caption={messageTranslate("admin.userProfile.sessionsTitle")}
      columns={columns()}
      rowKey={(session) => session.id}
      rows={props.page.sessionsGet()}
    />
  )
}

/** Security tab: authentication methods and sessions as two dense tables with icon-button revoke actions. */
export function DirectoryUserProfileSecurityTab(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  return (
    <div class="grid gap-3">
      <Show when={page().noticeGet()}>{(notice) => <AuthenticatedNotice message={notice()} />}</Show>
      <AuthenticatedSection
        class="shadow-none"
        description={messageTranslate("admin.userProfile.authDescription")}
        title={messageTranslate("admin.userProfile.authTitle")}
      >
        <Show
          when={page().methodsStatusGet() !== "loading"}
          fallback={
            <div class="grid gap-2 p-4">
              <For each={[0, 1, 2]}>{(index) => <AuthenticatedSkeleton class="h-8" index={index} />}</For>
            </div>
          }
        >
          <Show
            when={page().methodsStatusGet() !== "error"}
            fallback={
              <div class="p-4">
                <ProductionStatePanel
                  compact
                  detail={page().methodsErrorGet()?.message}
                  errorDetail={page().methodsErrorGet()}
                  onRetry={page().methodsReload}
                  state="error"
                />
              </div>
            }
          >
            <Show when={page().methodsGet()}>
              {(methods) => <AuthenticationMethodsTable methods={methods()} page={page()} />}
            </Show>
          </Show>
        </Show>
      </AuthenticatedSection>

      <AuthenticatedSection
        actions={
          <Show when={page().sessionsGet().length > 0 && page().permissionsGet().activate}>
            <AuthenticatedIconButton
              disabled={page().pendingIdGet() !== undefined}
              icon={mdiLogoutVariant}
              label={messageTranslate("admin.userProfile.revokeAll")}
              onClick={() => void page().sessionsRevokeAll()}
              tone="danger"
            />
          </Show>
        }
        class="shadow-none"
        description={messageTranslate("admin.userProfile.sessionsDescription")}
        title={messageTranslate("admin.userProfile.sessionsTitle")}
      >
        <Show
          when={page().sessionsStatusGet() !== "loading"}
          fallback={
            <div class="grid gap-2 p-4">
              <For each={[0, 1]}>{(index) => <AuthenticatedSkeleton class="h-8" index={index} />}</For>
            </div>
          }
        >
          <Show
            when={page().sessionsStatusGet() !== "error"}
            fallback={
              <div class="p-4">
                <ProductionStatePanel
                  compact
                  detail={page().sessionsErrorGet()?.message}
                  errorDetail={page().sessionsErrorGet()}
                  onRetry={page().sessionsReload}
                  state="error"
                />
              </div>
            }
          >
            <Show
              when={page().sessionsGet().length > 0}
              fallback={
                <div class="p-4">
                  <ProductionStatePanel
                    compact
                    detail={messageTranslate("admin.userProfile.sessionsEmptyDetail")}
                    state="empty"
                    title={messageTranslate("admin.userProfile.sessionsEmpty")}
                  />
                </div>
              }
            >
              <SessionsTable page={page()} />
            </Show>
          </Show>
        </Show>
      </AuthenticatedSection>
    </div>
  )
}
