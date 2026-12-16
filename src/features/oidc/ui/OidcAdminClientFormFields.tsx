import { For, Show } from "solid-js"
import { type JSX } from "@solidjs/web"
import type { SignalObject } from "#ui/utils/createSignalObject.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedSelect } from "../../../ui/authenticated/AuthenticatedSelect.js"
import { AuthenticatedSettingsCard } from "../../../ui/authenticated/AuthenticatedSettingsCard.js"
import { AuthenticatedSettingsGrid } from "../../../ui/authenticated/AuthenticatedSettingsGrid.js"
import { AuthenticatedSettingsList } from "../../../ui/authenticated/AuthenticatedSettingsList.js"
import { AuthenticatedSettingsRow } from "../../../ui/authenticated/AuthenticatedSettingsRow.js"
import { authenticatedControlClasses } from "../../../ui/authenticated/authenticatedControlClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProjectApplication } from "../../projects/public/projectApplicationSchema.js"
import type { ProjectListItem } from "../../projects/public/projectListItemSchema.js"

/** One lifetime input with a trailing seconds unit; empty means the server default. */
function OidcAdminLifetimeField(props: {
  readonly id: string
  readonly label: JSX.Element
  readonly signal: SignalObject<string>
}) {
  return (
    <AuthenticatedSettingsRow label={props.label} htmlFor={props.id}>
      <div class="relative min-w-0">
        <AuthenticatedInput
          class="pr-6"
          id={props.id}
          inputmode="numeric"
          placeholder={messageTranslate("admin.oidc.clients.serverDefault")}
          onInput={(event) => props.signal.set(event.currentTarget.value)}
          value={props.signal.get()}
        />
        <span class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          {messageTranslate("admin.redesign.s")}
        </span>
      </div>
    </AuthenticatedSettingsRow>
  )
}

/** A checkbox row with its label and help text; the hint is linked to the input for assistive technology. */
function OidcAdminToggleRow(props: {
  readonly checked: boolean
  readonly hint?: string
  readonly id: string
  readonly label: string
  readonly onChange: (checked: boolean) => void
}) {
  return (
    <AuthenticatedSettingsRow
      description={props.hint}
      descriptionId={props.hint === undefined ? undefined : `${props.id}-hint`}
      htmlFor={props.id}
      inline
      label={props.label}
    >
      <input
        aria-describedby={props.hint === undefined ? undefined : `${props.id}-hint`}
        checked={props.checked}
        class={authenticatedControlClasses.checkbox}
        id={props.id}
        onChange={(event) => props.onChange(event.currentTarget.checked)}
        type="checkbox"
      />
    </AuthenticatedSettingsRow>
  )
}

/** Wrapping group of labelled checkbox chips for a fixed set of supported values. */
function OidcAdminChoiceGroup(props: {
  readonly isChecked: (value: string) => boolean
  readonly onToggle: (value: string) => void
  readonly values: readonly string[]
}) {
  return (
    <div class="flex flex-wrap gap-1.5">
      <For each={props.values}>
        {(value) => (
          <label class="flex items-center gap-1.5 rounded-control border border-line-subtle px-2 py-1 text-xs font-medium">
            <input
              checked={props.isChecked(value)}
              class={authenticatedControlClasses.checkbox}
              onChange={() => props.onToggle(value)}
              type="checkbox"
            />
            <code class="font-mono text-xs">{value}</code>
          </label>
        )}
      </For>
    </div>
  )
}

/**
 * The client fields shared by registration and settings. Registration also chooses a client type,
 * which is immutable afterwards, so that control is only rendered when a type signal is supplied.
 * Project and application are clearable: the empty option submits null on edit and is omitted on create.
 */
export function OidcAdminClientFormFields(props: {
  readonly accessTokenLifetimeSeconds: SignalObject<string>
  readonly accessTokenRoleAssertion: SignalObject<boolean>
  readonly additionalOrigins: SignalObject<string>
  readonly applicationId: SignalObject<string>
  readonly applications: () => readonly ProjectApplication[]
  readonly clientType?: SignalObject<string>
  readonly devMode: SignalObject<boolean>
  readonly grants: () => readonly string[]
  readonly grantsSupported: readonly string[]
  readonly grantToggle: (grant: string) => void
  readonly idPrefix: string
  readonly idTokenLifetimeSeconds: SignalObject<string>
  readonly idTokenRoleAssertion: SignalObject<boolean>
  readonly idTokenUserinfoAssertion: SignalObject<boolean>
  readonly name: SignalObject<string>
  readonly postLogoutRedirectUris: SignalObject<string>
  readonly projectId: SignalObject<string>
  readonly projects: () => readonly ProjectListItem[]
  readonly projectSelect: (projectId: string) => void
  readonly applicationSelect: (applicationId: string) => void
  readonly redirectUris: SignalObject<string>
  readonly refreshTokenAbsoluteLifetimeSeconds: SignalObject<string>
  readonly refreshTokenIdleLifetimeSeconds: SignalObject<string>
  readonly requireConsent: SignalObject<boolean>
  readonly responseToggle: (response: string) => void
  readonly responses: () => readonly string[]
  readonly responsesSupported: readonly string[]
  readonly scopeToggle: (scope: string) => void
  readonly scopes: () => readonly string[]
  readonly scopesSupported: readonly string[]
  readonly trusted: SignalObject<boolean>
}) {
  const textareaClass = `${authenticatedControlClasses.textarea} min-h-[4rem] [field-sizing:content] break-all font-mono text-sm leading-5`
  const projectName = (projectId: string) =>
    projectId === ""
      ? messageTranslate("admin.oidc.clients.projectNone")
      : (props.projects().find((project) => project.id === projectId)?.name ?? projectId)
  const applicationName = (applicationId: string) =>
    applicationId === ""
      ? messageTranslate("admin.oidc.clients.applicationNone")
      : (props.applications().find((application) => application.id === applicationId)?.name ?? applicationId)
  return (
    <AuthenticatedSettingsGrid>
      <AuthenticatedSettingsCard title={messageTranslate("admin.configuration.generalTitle")}>
        <AuthenticatedSettingsList>
          <AuthenticatedSettingsRow
            label={messageTranslate("admin.oidc.clients.name")}
            htmlFor={`${props.idPrefix}-name`}
          >
            <AuthenticatedInput
              id={`${props.idPrefix}-name`}
              onInput={(event) => props.name.set(event.currentTarget.value)}
              value={props.name.get()}
            />
          </AuthenticatedSettingsRow>
          <Show when={props.clientType}>
            {(clientType) => (
              <AuthenticatedSettingsRow
                label={messageTranslate("admin.oidc.clients.type")}
                htmlFor={`${props.idPrefix}-type`}
                description={messageTranslate("admin.oidc.clients.typeHint")}
              >
                <AuthenticatedSelect
                  getOptions={() => ["confidential", "public"]}
                  id={`${props.idPrefix}-type`}
                  valueSignal={clientType()}
                  valueText={(type) =>
                    type === "public"
                      ? messageTranslate("admin.oidc.clients.typePublic")
                      : messageTranslate("admin.oidc.clients.typeConfidential")
                  }
                />
              </AuthenticatedSettingsRow>
            )}
          </Show>
          <AuthenticatedSettingsRow
            label={messageTranslate("admin.oidc.clients.project")}
            htmlFor={`${props.idPrefix}-project`}
          >
            <AuthenticatedSelect
              getOptions={() => ["", ...props.projects().map((project) => project.id)]}
              id={`${props.idPrefix}-project`}
              valueSignal={{ get: props.projectId.get, set: (next: string) => props.projectSelect(next) }}
              valueText={projectName}
            />
          </AuthenticatedSettingsRow>
          <AuthenticatedSettingsRow
            label={messageTranslate("admin.oidc.clients.application")}
            htmlFor={`${props.idPrefix}-application`}
          >
            <AuthenticatedSelect
              disabled={props.projectId.get() === ""}
              getOptions={() => ["", ...props.applications().map((application) => application.id)]}
              id={`${props.idPrefix}-application`}
              valueSignal={{
                get: props.applicationId.get,
                set: (next: string) => props.applicationSelect(next),
              }}
              valueText={applicationName}
            />
          </AuthenticatedSettingsRow>
        </AuthenticatedSettingsList>
      </AuthenticatedSettingsCard>

      <AuthenticatedSettingsCard title={messageTranslate("admin.redesign.redirectsOrigins")} wide>
        <AuthenticatedSettingsList>
          <AuthenticatedSettingsRow
            label={messageTranslate("admin.oidc.clients.redirectUris")}
            htmlFor={`${props.idPrefix}-redirects`}
            description={messageTranslate("admin.oidc.clients.exactMatchHint")}
          >
            <textarea
              class={textareaClass}
              id={`${props.idPrefix}-redirects`}
              onInput={(event) => props.redirectUris.set(event.currentTarget.value)}
              rows={2}
              value={props.redirectUris.get()}
            />
          </AuthenticatedSettingsRow>
          <AuthenticatedSettingsRow
            label={messageTranslate("admin.oidc.clients.postLogoutUris")}
            htmlFor={`${props.idPrefix}-post-logout`}
          >
            <textarea
              class={textareaClass}
              id={`${props.idPrefix}-post-logout`}
              onInput={(event) => props.postLogoutRedirectUris.set(event.currentTarget.value)}
              rows={2}
              value={props.postLogoutRedirectUris.get()}
            />
          </AuthenticatedSettingsRow>
          <AuthenticatedSettingsRow
            label={messageTranslate("admin.oidc.clients.additionalOrigins")}
            htmlFor={`${props.idPrefix}-additional-origins`}
            description={messageTranslate("admin.oidc.clients.additionalOriginsHint")}
          >
            <textarea
              class={textareaClass}
              id={`${props.idPrefix}-additional-origins`}
              onInput={(event) => props.additionalOrigins.set(event.currentTarget.value)}
              rows={2}
              value={props.additionalOrigins.get()}
            />
          </AuthenticatedSettingsRow>
        </AuthenticatedSettingsList>
      </AuthenticatedSettingsCard>

      <AuthenticatedSettingsCard
        description={messageTranslate("admin.oidc.clients.lifetimeHint")}
        title={messageTranslate("admin.oidc.clients.tokenLifetimes")}
      >
        <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] items-end gap-x-3 gap-y-4">
          <OidcAdminLifetimeField
            id={`${props.idPrefix}-access-lifetime`}
            label={messageTranslate("admin.oidc.clients.accessTokenLifetime")}
            signal={props.accessTokenLifetimeSeconds}
          />
          <OidcAdminLifetimeField
            id={`${props.idPrefix}-id-token-lifetime`}
            label={messageTranslate("admin.oidc.clients.idTokenLifetime")}
            signal={props.idTokenLifetimeSeconds}
          />
          <OidcAdminLifetimeField
            id={`${props.idPrefix}-refresh-idle-lifetime`}
            label={messageTranslate("admin.oidc.clients.refreshTokenIdleLifetime")}
            signal={props.refreshTokenIdleLifetimeSeconds}
          />
          <OidcAdminLifetimeField
            id={`${props.idPrefix}-refresh-absolute-lifetime`}
            label={messageTranslate("admin.oidc.clients.refreshTokenAbsoluteLifetime")}
            signal={props.refreshTokenAbsoluteLifetimeSeconds}
          />
        </div>
      </AuthenticatedSettingsCard>

      <AuthenticatedSettingsCard title={messageTranslate("admin.oidc.clients.compatibility")}>
        <AuthenticatedSettingsList>
          <OidcAdminToggleRow
            checked={props.idTokenUserinfoAssertion.get()}
            hint={messageTranslate("admin.oidc.clients.idTokenUserinfoAssertionHint")}
            id={`${props.idPrefix}-id-token-userinfo-assertion`}
            label={messageTranslate("admin.oidc.clients.idTokenUserinfoAssertion")}
            onChange={props.idTokenUserinfoAssertion.set}
          />
          <OidcAdminToggleRow
            checked={props.accessTokenRoleAssertion.get()}
            hint={messageTranslate("admin.oidc.clients.accessTokenRoleAssertionHint")}
            id={`${props.idPrefix}-access-token-role-assertion`}
            label={messageTranslate("admin.oidc.clients.accessTokenRoleAssertion")}
            onChange={props.accessTokenRoleAssertion.set}
          />
          <OidcAdminToggleRow
            checked={props.idTokenRoleAssertion.get()}
            hint={messageTranslate("admin.oidc.clients.idTokenRoleAssertionHint")}
            id={`${props.idPrefix}-id-token-role-assertion`}
            label={messageTranslate("admin.oidc.clients.idTokenRoleAssertion")}
            onChange={props.idTokenRoleAssertion.set}
          />
        </AuthenticatedSettingsList>
      </AuthenticatedSettingsCard>

      <AuthenticatedSettingsCard title={messageTranslate("admin.redesign.consentTrust")}>
        <AuthenticatedSettingsList>
          <OidcAdminToggleRow
            checked={props.requireConsent.get()}
            id={`${props.idPrefix}-require-consent`}
            label={messageTranslate("admin.oidc.clients.requireConsent")}
            onChange={props.requireConsent.set}
          />
          <OidcAdminToggleRow
            checked={props.trusted.get()}
            hint={messageTranslate("admin.oidc.clients.trustedHint")}
            id={`${props.idPrefix}-trusted`}
            label={messageTranslate("admin.oidc.clients.trusted")}
            onChange={props.trusted.set}
          />
          <OidcAdminToggleRow
            checked={props.devMode.get()}
            hint={messageTranslate("admin.oidc.clients.devModeHint")}
            id={`${props.idPrefix}-dev-mode`}
            label={messageTranslate("admin.oidc.clients.devMode")}
            onChange={props.devMode.set}
          />
        </AuthenticatedSettingsList>
      </AuthenticatedSettingsCard>

      <AuthenticatedSettingsCard class="@[80rem]:col-span-full" title={messageTranslate("admin.redesign.grantsScopes")}>
        <AuthenticatedSettingsList>
          <AuthenticatedSettingsRow label={messageTranslate("admin.oidc.clients.grantTypes")}>
            <OidcAdminChoiceGroup
              isChecked={(grant) => props.grants().includes(grant)}
              onToggle={props.grantToggle}
              values={props.grantsSupported}
            />
          </AuthenticatedSettingsRow>
          <AuthenticatedSettingsRow label={messageTranslate("admin.oidc.clients.responseTypes")}>
            <OidcAdminChoiceGroup
              isChecked={(response) => props.responses().includes(response)}
              onToggle={props.responseToggle}
              values={props.responsesSupported}
            />
          </AuthenticatedSettingsRow>
          <AuthenticatedSettingsRow label={messageTranslate("admin.oidc.clients.scopes")}>
            <OidcAdminChoiceGroup
              isChecked={(scope) => props.scopes().includes(scope)}
              onToggle={props.scopeToggle}
              values={props.scopesSupported}
            />
          </AuthenticatedSettingsRow>
        </AuthenticatedSettingsList>
      </AuthenticatedSettingsCard>
    </AuthenticatedSettingsGrid>
  )
}
