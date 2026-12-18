import { mdiAccountArrowRight } from "@adaptive-ds/mdi/mdiAccountArrowRight.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { authenticatedWarningOutlineButtonClass } from "../../../ui/authenticated/authenticatedWarningOutlineButtonClass.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { ImpersonationAdminRefusalNotice } from "./ImpersonationAdminRefusalNotice.js"
import { ImpersonationAdminSelectField } from "./ImpersonationAdminSelectField.js"
import { impersonationAdminDurationOptions } from "./impersonationAdminDurationOptions.js"
import type { ImpersonationAdminPageState } from "./impersonationAdminPageStateCreate.js"

/**
 * The guarded start form. A target, a mandatory reason, and a bounded duration are always
 * required, and the destructive start is confirmed before any request is sent. Fields sit in one
 * responsive grid so the form stays a compact band on wide screens.
 */
export function ImpersonationAdminStartForm(props: { readonly state: ImpersonationAdminPageState }) {
  const state = props.state
  return (
    <form
      class="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void state.impersonationStart()
      }}
    >
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] items-start gap-x-4 gap-y-3">
        <ImpersonationAdminSelectField
          id="impersonation-target"
          label={messageTranslate("admin.impersonation.target")}
          onChange={state.targetUserId.set}
          value={state.targetUserId.get()}
        >
          <For each={state.users()}>
            {(user) => (
              <option disabled={user.state !== "active"} value={user.id}>
                {state.userLabel(user)}
              </option>
            )}
          </For>
        </ImpersonationAdminSelectField>

        <ImpersonationAdminSelectField
          hint={messageTranslate("admin.impersonation.organizationHint")}
          id="impersonation-organization"
          label={messageTranslate("admin.impersonation.organization")}
          onChange={state.organizationId.set}
          value={state.organizationId.get()}
        >
          <option value="">{messageTranslate("admin.impersonation.noOrganization")}</option>
          <For each={state.organizations()}>
            {(organization) => <option value={organization.id}>{organization.name}</option>}
          </For>
        </ImpersonationAdminSelectField>

        <ImpersonationAdminSelectField
          hint={messageTranslate("admin.impersonation.durationHint")}
          id="impersonation-duration"
          label={messageTranslate("admin.impersonation.duration")}
          onChange={(value) => state.durationSeconds.set(Number(value))}
          value={String(state.durationSeconds.get())}
        >
          <For each={impersonationAdminDurationOptions}>
            {(seconds) => (
              <option value={String(seconds)}>
                {messageTranslate("admin.impersonation.durationMinutes", { count: seconds / 60 })}
              </option>
            )}
          </For>
        </ImpersonationAdminSelectField>

        <div class="grid min-w-0 content-start gap-1 sm:col-span-2">
          <Label class="text-sm font-medium" for="impersonation-reason">
            {messageTranslate("admin.impersonation.reason")}
          </Label>
          <AuthenticatedInput
            id="impersonation-reason"
            maxlength={256}
            onInput={(event) => state.reason.set(event.currentTarget.value)}
            required
            value={state.reason.get()}
          />
          <p class="m-0 text-xs text-muted-foreground">{messageTranslate("admin.impersonation.reasonHint")}</p>
        </div>
      </div>

      <Show when={state.validationMessage()}>
        {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
      </Show>
      <Show when={state.actionErrorGet()}>{(detail) => <ImpersonationAdminRefusalNotice detail={detail()} />}</Show>
      <div class="flex justify-end">
        <AuthenticatedButton
          class={authenticatedWarningOutlineButtonClass}
          disabled={state.pendingId() !== undefined}
          icon={mdiAccountArrowRight}
          type="submit"
          variant="outline"
        >
          {messageTranslate("admin.impersonation.start")}
        </AuthenticatedButton>
      </div>
    </form>
  )
}
