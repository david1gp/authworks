import { mdiAccountArrowRight } from "@adaptive-ds/mdi/mdiAccountArrowRight.js"
import { mdiAccountOffOutline } from "@adaptive-ds/mdi/mdiAccountOffOutline.js"
import { mdiArrowLeft } from "@adaptive-ds/mdi/mdiArrowLeft.js"
import { mdiBriefcase } from "@adaptive-ds/mdi/mdiBriefcase.js"
import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiCheck } from "@adaptive-ds/mdi/mdiCheck.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiDeleteOutline } from "@adaptive-ds/mdi/mdiDeleteOutline.js"
import { mdiEmailOutline } from "@adaptive-ds/mdi/mdiEmailOutline.js"
import { mdiKeyChange } from "@adaptive-ds/mdi/mdiKeyChange.js"
import { mdiPencil } from "@adaptive-ds/mdi/mdiPencil.js"
import { mdiShieldOutline } from "@adaptive-ds/mdi/mdiShieldOutline.js"
import { createEffect, Errored, For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { AuthenticatedActionMenu } from "../../../ui/authenticated/AuthenticatedActionMenu.js"
import { AuthenticatedAvatar } from "../../../ui/authenticated/AuthenticatedAvatar.js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedChip } from "../../../ui/authenticated/AuthenticatedChip.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedEmptyState } from "../../../ui/authenticated/AuthenticatedEmptyState.js"
import { AuthenticatedFieldList } from "../../../ui/authenticated/AuthenticatedFieldList.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedPageHeader } from "../../../ui/authenticated/AuthenticatedPageHeader.js"
import { AuthenticatedRelativeTime } from "../../../ui/authenticated/AuthenticatedRelativeTime.js"
import { AuthenticatedSearchField } from "../../../ui/authenticated/AuthenticatedSearchField.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { AuthenticatedSkeleton } from "../../../ui/authenticated/AuthenticatedSkeleton.js"
import { AuthenticatedTabs } from "../../../ui/authenticated/AuthenticatedTabs.js"
import type { AuthenticatedActionMenuItem } from "../../../ui/authenticated/authenticatedActionMenuItem.js"
import { authenticatedIconRegistry } from "../../../ui/authenticated/authenticatedIconRegistry.js"
import type { AuthenticatedTabItem } from "../../../ui/authenticated/authenticatedTabItem.js"
import { ConfirmDialog } from "../../../ui/confirm/ConfirmDialog.js"
import type { ConfirmState } from "../../../ui/confirm/confirmStateCreate.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ProductionErrorNotice } from "../../../ui/production/ProductionErrorNotice.js"
import { ProductionReloadRegion } from "../../../ui/production/ProductionReloadRegion.js"
import { ProductionStatePanel } from "../../../ui/production/ProductionStatePanel.js"
import { productionErrorBoundaryLog } from "../../../ui/production/productionErrorBoundaryLog.js"
import { DirectoryHoverCopyId } from "./DirectoryHoverCopyId.js"
import { DirectoryUserProfileAccessTab } from "./DirectoryUserProfileAccessTab.js"
import { DirectoryUserProfileSecurityTab } from "./DirectoryUserProfileSecurityTab.js"
import { directoryRoleIconGet } from "./directoryRoleIconGet.js"
import { directoryRoleLabelKeyGet } from "./directoryRoleLabelKeyGet.js"
import type { DirectoryUserProfilePageState } from "./directoryUserProfilePageStateCreate.js"
import { directoryUserProfileStateTone } from "./directoryUserProfilePermissions.js"

export type DirectoryUserProfileViewState = {
  readonly asParam: (() => string | undefined) | undefined
  readonly basePath: string
  readonly confirmState: ConfirmState
  readonly dialog: () => "edit-profile" | "assign-roles" | "set-password" | "delete" | "purge" | undefined
  readonly dialogOpenSet: (
    dialog: "edit-profile" | "assign-roles" | "set-password" | "delete" | "purge" | undefined,
  ) => (open: boolean) => void
  readonly navigateTo: (href: string) => void
  readonly organizationName: () => string
  readonly page: DirectoryUserProfilePageState
  readonly tab: () => "overview" | "access" | "security"
  readonly userId: () => string | undefined
  readonly withActor: (href: string) => string
}

/** The user profile page: sticky header with status and icon actions, a facts strip, tabs, and dense tab tables. */
export function DirectoryUserProfileView(props: { readonly state: DirectoryUserProfileViewState }) {
  const state = props.state
  const page = () => state.page
  const user = () => page().profileGet()?.user

  const baseHref = () => `${state.basePath}/users/${state.userId() ?? ""}`
  const tabHref = (tab: "overview" | "access" | "security") =>
    state.withActor(tab === "overview" ? baseHref() : `${baseHref()}?tab=${tab}`)
  const tabs: AuthenticatedTabItem[] = [
    {
      href: tabHref("overview"),
      icon: authenticatedIconRegistry.userProfileTabOverview,
      label: messageTranslate("admin.userProfile.overviewTab"),
      value: "overview",
    },
    {
      href: tabHref("access"),
      icon: authenticatedIconRegistry.userProfileTabAccess,
      label: messageTranslate("admin.userProfile.accessTab"),
      value: "access",
    },
    {
      href: tabHref("security"),
      icon: authenticatedIconRegistry.userProfileTabSecurity,
      label: messageTranslate("admin.userProfile.securityTab"),
      value: "security",
    },
  ]
  const backHref = () => state.withActor(`${state.basePath}/users`)

  /** Non-destructive actions live in the overflow menu; destructive ones are icon buttons in the header. */
  const actionItems = (): AuthenticatedActionMenuItem[] => {
    const current = user()
    if (current === undefined) return []
    const can = page().permissionsGet()
    const items: AuthenticatedActionMenuItem[] = []
    if (can.unlock && current.state === "locked")
      items.push({
        icon: mdiCheck,
        label: messageTranslate("admin.userProfile.unlock"),
        onSelect: () => void page().lifecycleSet("active"),
      })
    if (can.activate && current.state !== "active" && current.state !== "locked")
      items.push({
        icon: mdiCheck,
        label: messageTranslate("admin.userProfile.reactivate"),
        onSelect: () => void page().lifecycleSet("active"),
      })
    if (can.activate && current.state !== "deleted" && !current.emailVerified)
      items.push({
        icon: mdiEmailOutline,
        label: messageTranslate("admin.userProfile.resendVerification"),
        onSelect: () => void page().verificationResend(),
      })
    if (can.setPassword)
      items.push({
        icon: mdiShieldOutline,
        label: messageTranslate(
          current.emailVerified
            ? "admin.userProfile.verificationOverrideUnverify"
            : "admin.userProfile.verificationOverrideVerify",
        ),
        onSelect: () => void page().verificationOverrideSet(current.emailVerified ? "unverified" : "verified"),
      })
    if (can.impersonate && current.state === "active")
      items.push({
        icon: mdiAccountArrowRight,
        label: messageTranslate("admin.userProfile.impersonate"),
        onSelect: () => {
          state.navigateTo(state.withActor(`${state.basePath}/impersonation?userId=${encodeURIComponent(current.id)}`))
        },
      })
    if (can.setPassword)
      items.push({
        icon: mdiKeyChange,
        label: messageTranslate("admin.userProfile.setPassword"),
        onSelect: () => state.dialogOpenSet("set-password")(true),
      })
    if (can.grantRealmAdministrator)
      items.push({
        icon: directoryRoleIconGet("owner"),
        label: messageTranslate("admin.userProfile.makeRealmAdmin"),
        onSelect: () => void page().realmAdministratorGrant(),
      })
    if (can.revokeRealmAdministrator)
      items.push({
        icon: mdiShieldOutline,
        label: messageTranslate("admin.userProfile.removeRealmAdmin"),
        onSelect: () => void page().realmAdministratorRevoke(),
      })
    return items
  }

  const displayName = () => user()?.profile.displayName ?? user()?.userName ?? ""
  const pendingAny = () => page().pendingIdGet() !== undefined

  const headerActions = () => {
    const current = user()
    const can = page().permissionsGet()
    return (
      <>
        <AuthenticatedIconButton
          href={backHref()}
          icon={mdiArrowLeft}
          label={messageTranslate("admin.userProfile.backToUsers")}
        />
        <Show when={can.editProfile}>
          <AuthenticatedButton icon={mdiPencil} onClick={() => editProfileOpen(state)} variant="outline">
            {messageTranslate("admin.userProfile.editProfile")}
          </AuthenticatedButton>
        </Show>
        <Show when={can.activate && (current?.state === "active" || current?.state === "locked")}>
          <AuthenticatedIconButton
            disabled={pendingAny()}
            icon={mdiAccountOffOutline}
            label={messageTranslate("admin.userProfile.deactivate")}
            onClick={() => void page().lifecycleSet("inactive")}
            tone="danger"
          />
          <AuthenticatedIconButton
            disabled={pendingAny()}
            icon={mdiCancel}
            label={messageTranslate("admin.userProfile.suspend")}
            onClick={() => void page().lifecycleSet("suspended")}
            tone="danger"
          />
        </Show>
        <Show when={can.delete && current !== undefined && current.state !== "deleted"}>
          <AuthenticatedIconButton
            icon={mdiDeleteOutline}
            label={messageTranslate("admin.userProfile.deleteConfirmTitle")}
            onClick={() => state.dialogOpenSet("delete")(true)}
            tone="danger"
          />
        </Show>
        <Show when={page().actorGet().realmAdministrator && current?.state === "deleted"}>
          <AuthenticatedIconButton
            icon={mdiDeleteOutline}
            label={messageTranslate("admin.userProfile.purge")}
            onClick={() => state.dialogOpenSet("purge")(true)}
            tone="danger"
          />
        </Show>
        <Show when={actionItems().length > 0}>
          <AuthenticatedActionMenu items={actionItems()} />
        </Show>
      </>
    )
  }

  return (
    <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
      <ConfirmDialog state={state.confirmState} titleKey="admin.common.confirmTitle" />

      <Show
        when={page().statusGet() !== "loading"}
        fallback={
          <>
            <AuthenticatedPageHeader title={messageTranslate("admin.users.detailTitle")} />
            <div aria-label={messageTranslate("common.loading")} class="grid gap-3" role="status">
              <div class="flex items-start gap-4">
                <AuthenticatedSkeleton class="size-12 rounded-full" />
                <div class="grid flex-1 gap-2">
                  <AuthenticatedSkeleton class="h-5 w-56" />
                  <AuthenticatedSkeleton class="h-4 w-72" />
                </div>
              </div>
              <AuthenticatedSkeleton class="h-9 w-full" />
              <AuthenticatedSkeleton class="h-48 w-full" />
            </div>
          </>
        }
      >
        <ProductionReloadRegion reloading={page().reloadingGet()}>
          <Show
            when={page().statusGet() === "ready"}
            fallback={
              <>
                <AuthenticatedPageHeader
                  actions={
                    <AuthenticatedIconButton
                      href={backHref()}
                      icon={mdiArrowLeft}
                      label={messageTranslate("admin.userProfile.backToUsers")}
                    />
                  }
                  title={messageTranslate("admin.users.detailTitle")}
                />
                <ProductionStatePanel
                  detail={page().errorGet()?.message}
                  errorDetail={page().errorGet()}
                  onRetry={page().statusGet() === "error" ? page().reload : undefined}
                  state={
                    page().statusGet() === "expired" || page().statusGet() === "permission-denied"
                      ? "inaccessible"
                      : "error"
                  }
                />
              </>
            }
          >
            <Show when={user()}>
              {(current) => (
                <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
                  <AuthenticatedPageHeader
                    actions={headerActions()}
                    meta={
                      <>
                        <AuthenticatedChip
                          label={messageTranslate(`admin.users.lifecycle.${current().state}`)}
                          tone={directoryUserProfileStateTone(current().state)}
                        />
                        <Show when={page().targetRolesGet()?.[0]}>
                          {(role) => (
                            <AuthenticatedChip
                              icon={directoryRoleIconGet(role())}
                              label={messageTranslate(directoryRoleLabelKeyGet(role()))}
                              tone="accent"
                            />
                          )}
                        </Show>
                      </>
                    }
                    title={displayName()}
                  />

                  <Show when={page().noticeGet()}>{(notice) => <AuthenticatedNotice message={notice()} />}</Show>
                  <Show when={page().actionErrorGet()}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>

                  <div class="flex flex-wrap items-start gap-x-5 gap-y-3">
                    <AuthenticatedAvatar name={displayName()} size="lg" src={current().profile.picture?.url} />
                    <AuthenticatedFieldList
                      class="min-w-0 flex-1 basis-72"
                      fields={[
                        {
                          label: "ID",
                          value: (
                            <DirectoryHoverCopyId
                              label={messageTranslate("admin.redesign.userId")}
                              value={current().id}
                            />
                          ),
                        },
                        {
                          label: messageTranslate("admin.userProfile.email"),
                          wide: true,
                          value: (
                            <span class="inline-flex min-w-0 max-w-full items-center gap-1">
                              <span class="min-w-0 [overflow-wrap:anywhere]">{current().email}</span>
                              <Show when={current().emailVerified}>
                                <span
                                  aria-label={messageTranslate("admin.userProfile.emailVerified")}
                                  class="shrink-0 text-success"
                                  role="img"
                                  title={messageTranslate("admin.userProfile.emailVerified")}
                                >
                                  <Icon aria-hidden="true" class="size-3.5" path={mdiCheck} />
                                </span>
                              </Show>
                            </span>
                          ),
                        },
                        {
                          label: messageTranslate("admin.userProfile.username"),
                          value: <span class="font-mono">@{current().userName}</span>,
                        },
                        {
                          label: messageTranslate("admin.userProfile.lastSignIn"),
                          value: (
                            <AuthenticatedRelativeTime
                              fallback={
                                <span class="text-muted-foreground">{messageTranslate("admin.userProfile.never")}</span>
                              }
                              value={current().lastSignInAt}
                            />
                          ),
                        },
                        {
                          label: messageTranslate("admin.userProfile.memberSince"),
                          value: <AuthenticatedRelativeTime value={current().createdAt} />,
                        },
                      ]}
                    />
                  </div>

                  <AuthenticatedTabs
                    active={state.tab()}
                    items={tabs}
                    label={messageTranslate("admin.users.detailTitle")}
                  />

                  <Errored
                    fallback={(error) => {
                      productionErrorBoundaryLog(error(), "directoryUserProfile")
                      return (
                        <ProductionStatePanel
                          detail={page().errorGet()?.message}
                          errorDetail={page().errorGet()}
                          onRetry={page().reload}
                          state="error"
                        />
                      )
                    }}
                  >
                    <Show when={state.tab() === "overview"}>
                      <OverviewTab state={state} />
                    </Show>
                    <Show when={state.tab() === "access"}>
                      <DirectoryUserProfileAccessTab state={state} />
                    </Show>
                    <Show when={state.tab() === "security"}>
                      <DirectoryUserProfileSecurityTab state={state} />
                    </Show>
                  </Errored>

                  <EditProfileDialog state={state} />
                  <SetPasswordDialog state={state} />
                  <DeleteUserDialog state={state} />
                  <PurgeUserDialog state={state} />
                  <AssignRolesDialog state={state} />
                </div>
              )}
            </Show>
          </Show>
        </ProductionReloadRegion>
      </Show>
    </div>
  )
}

/** Seeds the edit draft from the loaded user, then opens the edit-profile dialog. */
function editProfileOpen(state: DirectoryUserProfileViewState) {
  const current = state.page.profileGet()?.user
  if (current === undefined) return
  state.page.profileEditLoad({
    profile: {
      displayName: current.profile.displayName,
      firstName: current.profile.firstName,
      lastName: current.profile.lastName,
      nickName: current.profile.nickName,
      preferredLanguage: current.profile.preferredLanguage,
    },
    userName: current.userName,
  })
  state.dialogOpenSet("edit-profile")(true)
}

function OverviewTab(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const user = () => page().profileGet()?.user
  return (
    <AuthenticatedSection class="shadow-none" padded title={messageTranslate("admin.userProfile.profileTitle")}>
      <Show
        when={user()}
        fallback={<AuthenticatedEmptyState title={messageTranslate("admin.userProfile.missingId")} />}
      >
        {(current) => (
          <AuthenticatedFieldList
            fields={[
              { label: messageTranslate("admin.users.displayName"), value: current().profile.displayName ?? "—" },
              { label: messageTranslate("admin.users.firstName"), value: current().profile.firstName ?? "—" },
              { label: messageTranslate("admin.users.lastName"), value: current().profile.lastName ?? "—" },
              { label: messageTranslate("admin.users.nickName"), value: current().profile.nickName ?? "—" },
              {
                label: messageTranslate("admin.userProfile.preferredLanguage"),
                value: current().profile.preferredLanguage ?? "—",
              },
              { label: messageTranslate("admin.userProfile.phone"), value: current().phoneNumber ?? "—" },
            ]}
          />
        )}
      </Show>
    </AuthenticatedSection>
  )
}

function EditProfileDialog(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const user = () => page().profileGet()?.user
  return (
    <AuthenticatedDialog
      onOpenChange={(open) => {
        if (!open) props.state.dialogOpenSet("edit-profile")(false)
      }}
      open={props.state.dialog() === "edit-profile"}
      title={messageTranslate("admin.userProfile.editProfileTitle")}
    >
      <form
        class="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void (async () => {
            const saved = await page().profileSave()
            if (saved) props.state.dialogOpenSet("edit-profile")(false)
          })()
        }}
      >
        <Show when={user()}>
          {(current) => (
            <div class="grid gap-4 sm:grid-cols-2">
              <ProfileField
                id="user-profile-display-name"
                label={messageTranslate("admin.users.displayName")}
                onInput={(value) => page().profileDraftSet("displayName", value)}
                value={page().profileDraftGet().displayName ?? current().profile.displayName ?? ""}
              />
              <ProfileField
                id="user-profile-first-name"
                label={messageTranslate("admin.users.firstName")}
                onInput={(value) => page().profileDraftSet("firstName", value)}
                value={page().profileDraftGet().firstName ?? current().profile.firstName ?? ""}
              />
              <ProfileField
                id="user-profile-last-name"
                label={messageTranslate("admin.users.lastName")}
                onInput={(value) => page().profileDraftSet("lastName", value)}
                value={page().profileDraftGet().lastName ?? current().profile.lastName ?? ""}
              />
              <ProfileField
                id="user-profile-nick-name"
                label={messageTranslate("admin.users.nickName")}
                onInput={(value) => page().profileDraftSet("nickName", value)}
                value={page().profileDraftGet().nickName ?? current().profile.nickName ?? ""}
              />
              <ProfileField
                id="user-profile-language"
                label={messageTranslate("admin.userProfile.preferredLanguage")}
                onInput={(value) => page().profileDraftSet("preferredLanguage", value)}
                value={page().profileDraftGet().preferredLanguage ?? current().profile.preferredLanguage ?? ""}
              />
            </div>
          )}
        </Show>
        <Show when={page().formErrorGet()}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
        <div class="flex justify-end gap-2">
          <AuthenticatedButton
            disabled={page().pendingIdGet() !== undefined}
            icon={mdiContentSave}
            type="submit"
            variant="filledBlue"
          >
            {messageTranslate("common.save")}
          </AuthenticatedButton>
        </div>
      </form>
    </AuthenticatedDialog>
  )
}

function ProfileField(props: {
  readonly id: string
  readonly label: string
  readonly onInput: (value: string) => void
  readonly value: string
}) {
  return (
    <div class="grid gap-1.5">
      <Label class="text-sm font-medium" for={props.id}>
        {props.label}
      </Label>
      <AuthenticatedInput
        id={props.id}
        maxlength={128}
        onInput={(event) => props.onInput(event.currentTarget.value)}
        value={props.value}
      />
    </div>
  )
}

function SetPasswordDialog(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  return (
    <AuthenticatedDialog
      description={messageTranslate("admin.userProfile.setPasswordDescription")}
      onOpenChange={(open) => {
        if (!open) props.state.dialogOpenSet("set-password")(false)
      }}
      open={props.state.dialog() === "set-password"}
      title={messageTranslate("admin.userProfile.setPasswordTitle")}
    >
      <form
        class="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void (async () => {
            const saved = await page().passwordSubmit()
            if (saved) props.state.dialogOpenSet("set-password")(false)
          })()
        }}
      >
        <div class="grid gap-1.5">
          <Label class="text-sm font-medium" for="user-profile-password">
            {messageTranslate("admin.userProfile.passwordNew")}
          </Label>
          <AuthenticatedInput
            autocomplete="new-password"
            id="user-profile-password"
            onInput={(event) => page().passwordSet(event.currentTarget.value)}
            type="password"
            value={page().passwordGet()}
          />
        </div>
        <div class="grid gap-1.5">
          <Label class="text-sm font-medium" for="user-profile-password-confirm">
            {messageTranslate("admin.userProfile.passwordConfirm")}
          </Label>
          <AuthenticatedInput
            autocomplete="new-password"
            id="user-profile-password-confirm"
            onInput={(event) => page().passwordConfirmSet(event.currentTarget.value)}
            type="password"
            value={page().passwordConfirmGet()}
          />
        </div>
        <Show when={page().formErrorGet()}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
        <div class="flex justify-end gap-2">
          <AuthenticatedButton
            disabled={page().pendingIdGet() !== undefined}
            icon={mdiKeyChange}
            type="submit"
            variant="filledBlue"
          >
            {messageTranslate("admin.userProfile.setPassword")}
          </AuthenticatedButton>
        </div>
      </form>
    </AuthenticatedDialog>
  )
}

function DeleteUserDialog(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const user = () => page().profileGet()?.user
  const close = () => {
    page().deleteConfirmSet("")
    props.state.dialogOpenSet("delete")(false)
  }
  return (
    <AuthenticatedDialog
      description={messageTranslate("admin.users.deleteWarning")}
      onOpenChange={(open) => {
        if (!open) close()
      }}
      open={props.state.dialog() === "delete" && user() !== undefined}
      title={messageTranslate("admin.userProfile.deleteConfirmTitle")}
    >
      <DeleteUserBody close={close} state={props.state} />
    </AuthenticatedDialog>
  )
}

function DeleteUserBody(props: { readonly close: () => void; readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const user = () => page().profileGet()?.user
  return (
    <Show when={user()}>
      {(current) => (
        <form
          class="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void (async () => {
              const removed = await page().deleteSubmit()
              if (removed) {
                props.close()
                props.state.navigateTo(props.state.withActor(`${props.state.basePath}/users`))
              }
            })()
          }}
        >
          <p class="text-sm text-muted-foreground">
            {messageTranslate("admin.userProfile.deleteConfirm", { userName: current().userName })}
          </p>
          <p class="text-sm text-muted-foreground">
            {messageTranslate("admin.userProfile.deleteConfirmType", { userName: current().userName })}
          </p>
          <div class="grid gap-1.5">
            <Label class="text-sm font-medium" for="user-profile-delete-confirm">
              {messageTranslate("admin.userProfile.username")}
            </Label>
            <AuthenticatedInput
              autocomplete="off"
              id="user-profile-delete-confirm"
              onInput={(event) => page().deleteConfirmSet(event.currentTarget.value)}
              value={page().deleteConfirmGet()}
            />
          </div>
          <Show when={page().formErrorGet()}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
          <div class="flex justify-end gap-2">
            <AuthenticatedButton
              disabled={page().pendingIdGet() !== undefined}
              icon={mdiDeleteOutline}
              type="submit"
              variant="filledRed"
            >
              {messageTranslate("admin.userProfile.deleteConfirmTitle")}
            </AuthenticatedButton>
          </div>
        </form>
      )}
    </Show>
  )
}

function PurgeUserDialog(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const user = () => page().profileGet()?.user
  const close = () => {
    page().purgeConfirmSet("")
    props.state.dialogOpenSet("purge")(false)
  }
  return (
    <AuthenticatedDialog
      description={messageTranslate("admin.userProfile.purgeWarning")}
      onOpenChange={(open) => {
        if (!open) close()
      }}
      open={props.state.dialog() === "purge" && user() !== undefined}
      title={messageTranslate("admin.userProfile.purgeConfirmTitle")}
    >
      <PurgeUserBody close={close} state={props.state} />
    </AuthenticatedDialog>
  )
}

function PurgeUserBody(props: { readonly close: () => void; readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const user = () => page().profileGet()?.user
  return (
    <Show when={user()}>
      {(current) => (
        <form
          class="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void (async () => {
              const purged = await page().purgeSubmit()
              if (purged) {
                props.close()
                props.state.navigateTo(props.state.withActor(`${props.state.basePath}/users`))
              }
            })()
          }}
        >
          <p class="text-sm text-muted-foreground">
            {messageTranslate("admin.userProfile.purgeConfirm", { userName: current().userName })}
          </p>
          <p class="text-sm text-muted-foreground">
            {messageTranslate("admin.userProfile.purgeConfirmType", { userName: current().userName })}
          </p>
          <div class="grid gap-1.5">
            <Label class="text-sm font-medium" for="user-profile-purge-confirm">
              {messageTranslate("admin.userProfile.username")}
            </Label>
            <AuthenticatedInput
              autocomplete="off"
              id="user-profile-purge-confirm"
              onInput={(event) => page().purgeConfirmSet(event.currentTarget.value)}
              value={page().purgeConfirmGet()}
            />
          </div>
          <Show when={page().formErrorGet()}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
          <div class="flex justify-end gap-2">
            <AuthenticatedButton
              disabled={page().pendingIdGet() !== undefined}
              icon={mdiDeleteOutline}
              type="submit"
              variant="filledRed"
            >
              {messageTranslate("admin.userProfile.purgeConfirmTitle")}
            </AuthenticatedButton>
          </div>
        </form>
      )}
    </Show>
  )
}

function AssignRolesDialog(props: { readonly state: DirectoryUserProfileViewState }) {
  const page = () => props.state.page
  const opened = () => props.state.dialog() === "assign-roles"
  const dialogQuery = () => page().assignSearchGet().trim().toLowerCase()
  const dialogProjects = () =>
    page()
      .projectsGet()
      .filter((project) => dialogQuery().length === 0 || project.name.toLowerCase().includes(dialogQuery()))
  const dialogProjectsLoad = async () => {
    await page().projectsEnsure()
    const projects = page().projectsGet()
    if (projects.length > 0) await page().assignRolesLoad(projects[0]?.id ?? "")
  }
  createEffect(
    () => (opened() ? page() : undefined),
    (currentPage) => {
      if (currentPage === undefined) return
      const first = currentPage.projectsGet()[0]
      if (first === undefined) void dialogProjectsLoad()
      else if (currentPage.assignProjectId.get().length === 0) void currentPage.assignRolesLoad(first.id)
    },
  )
  const selected = () =>
    page()
      .projectRolesGet()
      .filter((role) => page().assignRoleKeysGet().includes(role.key))
  return (
    <AuthenticatedDialog
      description={messageTranslate("admin.userProfile.assignRolesStepProject")}
      onOpenChange={(open) => {
        if (!open) props.state.dialogOpenSet("assign-roles")(false)
      }}
      open={props.state.dialog() === "assign-roles"}
      title={messageTranslate("admin.userProfile.assignRolesDialogTitle")}
    >
      <div class="grid gap-4">
        <Show when={page().pendingIdGet() === undefined && dialogProjects().length === 0}>
          <AuthenticatedEmptyState title={messageTranslate("admin.userProfile.assignRolesEmpty")} />
        </Show>
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid content-start gap-2">
            <AuthenticatedSearchField
              onInput={(value) => page().assignSearchSet(value)}
              placeholder={messageTranslate("admin.userProfile.assignRolesSearch")}
              value={page().assignSearchGet()}
            />
            <div
              class="grid gap-1.5"
              role="listbox"
              aria-label={messageTranslate("admin.userProfile.assignRolesProject")}
            >
              <For each={dialogProjects()}>
                {(project) => (
                  <button
                    aria-selected={page().assignProjectId.get() === project.id ? "true" : "false"}
                    class={`flex items-center justify-between gap-2 rounded-control border px-3 py-2 text-left text-sm font-medium transition-colors ${
                      page().assignProjectId.get() === project.id
                        ? "border-accent/50 bg-accent-soft"
                        : "border-line bg-surface hover:border-line-strong"
                    }`}
                    onClick={() => void page().assignRolesLoad(project.id)}
                    role="option"
                    type="button"
                  >
                    <span class="flex min-w-0 items-center gap-2">
                      <Icon aria-hidden="true" class="size-4 shrink-0 text-accent" path={mdiBriefcase} />
                      <span class="truncate">{project.name}</span>
                    </span>
                    <Show when={project.owned}>
                      <AuthenticatedChip label={messageTranslate("admin.roles.projects.owned")} tone="accent" />
                    </Show>
                  </button>
                )}
              </For>
            </div>
          </div>
          <div class="grid content-start gap-2">
            <p class="text-sm font-medium">{messageTranslate("admin.userProfile.assignRolesRoles")}</p>
            <AuthenticatedSelect
              getOptions={() =>
                page()
                  .projectsGet()
                  .map((project) => project.id)
              }
              id="user-profile-assign-project"
              valueSignal={page().assignProjectId}
              valueText={(id) =>
                page()
                  .projectsGet()
                  .find((project) => project.id === id)?.name ?? id
              }
            />
            <Show
              when={page().projectRolesGet().length > 0}
              fallback={
                <p class="text-xs text-muted-foreground">{messageTranslate("admin.userProfile.assignRolesEmpty")}</p>
              }
            >
              <div class="grid gap-1.5">
                <For each={page().projectRolesGet()}>
                  {(role) => (
                    <label class="flex cursor-pointer items-center gap-2 rounded-control border border-line px-3 py-2 text-sm">
                      <input
                        checked={page().assignRoleKeysGet().includes(role.key)}
                        class="size-4 accent-[var(--color-accent)]"
                        onChange={() => page().assignRoleToggle(role.key)}
                        type="checkbox"
                      />
                      <span class="min-w-0 flex-1">
                        <span class="block truncate font-medium">{role.displayName}</span>
                        <span class="block truncate font-mono text-xs text-muted-foreground">{role.key}</span>
                      </span>
                    </label>
                  )}
                </For>
              </div>
            </Show>
            <p class="text-xs text-muted-foreground">
              {messageTranslate("admin.userProfile.assignRolesSelected", { count: selected().length })}
            </p>
          </div>
        </div>
        <Show when={page().formErrorGet()}>{(detail) => <ProductionErrorNotice detail={detail()} />}</Show>
        <div class="flex justify-end gap-2">
          <AuthenticatedButton
            disabled={page().pendingIdGet() !== undefined}
            icon={mdiContentSave}
            onClick={() =>
              void (async () => {
                const saved = await page().assignRolesSave()
                if (saved) props.state.dialogOpenSet("assign-roles")(false)
              })()
            }
            variant="filledBlue"
          >
            {messageTranslate("admin.userProfile.assignRolesSave")}
          </AuthenticatedButton>
        </div>
      </div>
    </AuthenticatedDialog>
  )
}
