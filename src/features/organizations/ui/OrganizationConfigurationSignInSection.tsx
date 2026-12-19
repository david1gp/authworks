import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { For, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedSettingsGrid } from "../../../ui/authenticated/AuthenticatedSettingsGrid.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { authenticatedControlClasses } from "../../../ui/authenticated/authenticatedControlClasses.js"
import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { OrganizationLoginPolicy } from "../public/organizationLoginPolicySchema.js"
import { OrganizationAdminNotice } from "./OrganizationAdminNotice.js"
import { OrganizationAdminSecurityPolicyView } from "./OrganizationAdminSecurityPolicyView.js"
import { OrganizationAdminState } from "./OrganizationAdminState.js"
import { OrganizationConfigurationField } from "./OrganizationConfigurationField.js"
import type { organizationAdminPageStateCreate } from "./organizationAdminPageStateCreate.js"
import type { organizationAdminScreenStateCreate } from "./organizationAdminScreenStateCreate.js"

type ConfigurationPage = ReturnType<typeof organizationAdminPageStateCreate>
type ConfigurationScreen = ReturnType<typeof organizationAdminScreenStateCreate>

type PolicyKey = keyof Omit<
  OrganizationLoginPolicy,
  | "allowedFactors"
  | "minimumStepUpAssurance"
  | "preferredFactorOrder"
  | "providerIds"
  | "requiredMfa"
  | "sessionLifetimeSeconds"
  | "mfaInitSkipLifetimeSeconds"
  | "secondFactorCheckLifetimeSeconds"
  | "multiFactorCheckLifetimeSeconds"
>

type PolicyMfaLifetimeKey =
  "mfaInitSkipLifetimeSeconds" | "secondFactorCheckLifetimeSeconds" | "multiFactorCheckLifetimeSeconds"

const policyFields = [
  { key: "allowPassword", labelKey: "admin.organizations.policy.password" },
  { key: "allowPasswordRecovery", labelKey: "admin.organizations.policy.passwordRecovery" },
  { key: "allowPasskey", labelKey: "admin.organizations.policy.passkey" },
  { key: "allowEmailOtp", labelKey: "admin.organizations.policy.emailOtp" },
  { key: "allowWhatsappOtp", labelKey: "admin.organizations.policy.whatsappOtp" },
  { key: "allowExternalIdentity", labelKey: "admin.organizations.policy.externalIdentity" },
  { key: "allowExternalIdentityAutoLinking", labelKey: "admin.organizations.policy.autoLinking" },
  { key: "forceMfaLocalOnly", labelKey: "admin.organizations.policy.forceMfaLocalOnly" },
  { key: "allowRegistration", labelKey: "admin.organizations.policy.registration" },
  { key: "allowDomainDiscovery", labelKey: "admin.organizations.policy.domainDiscovery" },
] as const satisfies readonly { key: PolicyKey; labelKey: MessageKey }[]

const policyMfaLifetimeFields = [
  { key: "mfaInitSkipLifetimeSeconds", labelKey: "admin.organizations.policy.mfaInitSkipLifetime" },
  { key: "secondFactorCheckLifetimeSeconds", labelKey: "admin.organizations.policy.secondFactorLifetime" },
  { key: "multiFactorCheckLifetimeSeconds", labelKey: "admin.organizations.policy.multiFactorLifetime" },
] as const satisfies readonly { key: PolicyMfaLifetimeKey; labelKey: MessageKey }[]

/** Sign-in section: login policy as a compact toggle grid with lifetimes, plus the MFA and assurance panel. */
export function OrganizationConfigurationSignInSection(props: {
  readonly canEdit: boolean
  readonly page: ConfigurationPage
  readonly screen: ConfigurationScreen
}) {
  const policy = () => props.screen.policyDraft()
  const optionClass =
    "grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-sm px-2 py-1.5 text-sm font-medium hover:bg-hover"
  return (
    <OrganizationAdminState
      emptyDetail={messageTranslate("admin.organizations.configuration.signInDescription")}
      error={props.page.error()}
      onRetry={props.page.reload}
      reloading={props.page.reloading()}
      status={props.page.status()}
    >
      <OrganizationAdminNotice notice={props.page.notice()} refusal={props.page.actionErrorGet()} />
      <AuthenticatedSettingsGrid class="items-start">
        <AuthenticatedSection
          description={messageTranslate("admin.configuration.loginDescription")}
          padded
          title={messageTranslate("admin.configuration.loginTitle")}
        >
          <form
            class="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!props.canEdit) return
              void props.screen.policySubmit(event)
            }}
          >
            <div class="-mx-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-x-3 gap-y-0.5">
              <For each={policyFields}>
                {(field) => (
                  <label class={optionClass} for={`configuration-policy-${field.key}`}>
                    <input
                      checked={policy()[field.key] ?? false}
                      class={authenticatedControlClasses.checkbox}
                      disabled={!props.canEdit}
                      id={`configuration-policy-${field.key}`}
                      onChange={() => props.screen.policyToggle(field.key)}
                      type="checkbox"
                    />
                    <span class="min-w-0">{messageTranslate(field.labelKey)}</span>
                    <Show
                      when={
                        props.screen.securityPolicy === undefined &&
                        (props.page.overrides()[field.key] === undefined || props.page.overrides()[field.key] === null)
                      }
                    >
                      <AuthenticatedStatus
                        label={messageTranslate("admin.organizations.policy.inherited")}
                        tone="neutral"
                      />
                    </Show>
                  </label>
                )}
              </For>
            </div>

            <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-3 gap-y-3 border-t border-line-subtle pt-3">
              <OrganizationConfigurationField
                for="configuration-policy-session-lifetime"
                hint={messageTranslate("admin.organizations.policy.sessionLifetimeHint")}
                label={messageTranslate("admin.organizations.policy.sessionLifetime")}
              >
                <AuthenticatedInput
                  disabled={!props.canEdit}
                  id="configuration-policy-session-lifetime"
                  inputmode="numeric"
                  max={31536000}
                  min={1}
                  onInput={(event) => props.screen.policySessionLifetimeSet(event.currentTarget.value)}
                  type="number"
                  value={policy().sessionLifetimeSeconds ?? ""}
                />
              </OrganizationConfigurationField>
              <For each={policyMfaLifetimeFields}>
                {(field) => (
                  <OrganizationConfigurationField
                    for={`configuration-policy-${field.key}`}
                    label={messageTranslate(field.labelKey)}
                  >
                    <AuthenticatedInput
                      disabled={!props.canEdit}
                      id={`configuration-policy-${field.key}`}
                      inputmode="numeric"
                      max={31536000}
                      min={1}
                      onInput={(event) => props.screen.policyLifetimeSet(field.key, event.currentTarget.value)}
                      type="number"
                      value={policy()[field.key] ?? ""}
                    />
                  </OrganizationConfigurationField>
                )}
              </For>
              <p class="m-0 text-xs text-muted-foreground [grid-column:1/-1]">
                {messageTranslate("admin.organizations.policy.lifetimeUnsetHint")}
              </p>
            </div>

            <Show when={props.page.providers().length > 0 || props.screen.policyDraft().providerIds != null}>
              <div class="grid min-w-0 gap-1 border-t border-line-subtle pt-3">
                <p class="m-0 text-sm font-medium">
                  {messageTranslate("admin.organizations.policy.providerAllowlist")}
                </p>
                <p class="m-0 text-xs text-muted-foreground">
                  {messageTranslate("admin.organizations.policy.providerAllowlistDescription")}
                </p>
                <div class="-mx-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-x-3 gap-y-0.5">
                  <For each={props.page.providers()}>
                    {(provider) => (
                      <label
                        class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-sm px-2 py-1.5 text-sm font-medium hover:bg-hover"
                        for={`configuration-policy-provider-${provider.id}`}
                      >
                        <input
                          checked={(() => {
                            const allowlisted = policy().providerIds
                            return allowlisted == null ? true : allowlisted.includes(provider.id)
                          })()}
                          class={authenticatedControlClasses.checkbox}
                          disabled={!props.canEdit}
                          id={`configuration-policy-provider-${provider.id}`}
                          onChange={() => props.screen.policyProviderAllowlistToggle(provider.id)}
                          type="checkbox"
                        />
                        <span class="min-w-0 truncate" title={provider.displayName}>
                          {provider.displayName}
                        </span>
                      </label>
                    )}
                  </For>
                </div>
                <Show
                  when={(policy().providerIds ?? []).some(
                    (id) => !props.page.providers().some((provider) => provider.id === id),
                  )}
                >
                  <div class="flex flex-wrap gap-1.5">
                    <For
                      each={(policy().providerIds ?? []).filter(
                        (id) => !props.page.providers().some((provider) => provider.id === id),
                      )}
                    >
                      {(id) => (
                        <span class="inline-flex min-w-0 items-center gap-1.5 rounded-control border border-line-subtle px-2 py-1 text-xs">
                          <span class="min-w-0 truncate" title={id}>
                            {id}
                          </span>
                          <button
                            aria-label={messageTranslate("common.remove")}
                            class="text-muted-foreground hover:text-foreground"
                            disabled={!props.canEdit}
                            onClick={() => props.screen.policyProviderAllowlistToggle(id)}
                            type="button"
                          >
                            <Icon path={mdiCancel} class="size-3.5" />
                          </button>
                        </span>
                      )}
                    </For>
                  </div>
                </Show>
                <Show when={props.canEdit && props.screen.policyDraft().providerIds != null}>
                  <div>
                    <AuthenticatedButton
                      onClick={props.screen.policyProviderAllowlistReset}
                      type="button"
                      variant="outline"
                    >
                      {messageTranslate("admin.organizations.policy.providerAllowlistReset")}
                    </AuthenticatedButton>
                  </div>
                </Show>
              </div>
            </Show>
            <Show when={props.canEdit}>
              <div class="flex justify-end border-t border-line-subtle pt-3">
                <AuthenticatedButton
                  disabled={props.page.pendingId() === "policy"}
                  icon={mdiContentSave}
                  type="submit"
                  variant="filledBlue"
                >
                  {messageTranslate("common.save")}
                </AuthenticatedButton>
              </div>
            </Show>
          </form>
        </AuthenticatedSection>

        <OrganizationAdminSecurityPolicyView
          allowedFactors={props.screen.securityPolicy.effectiveAllowedFactors()}
          assurance={props.screen.securityPolicy.effectiveMinimumStepUpAssurance()}
          fieldInherited={props.screen.securityPolicy.fieldInherited}
          onAllowedFactorToggle={(factor) => props.canEdit && props.screen.securityPolicy.allowedFactorToggle(factor)}
          onAssuranceInput={(value) => props.canEdit && props.screen.securityPolicy.minimumStepUpAssuranceSet(value)}
          onFieldOverrideSet={(key, overridden) =>
            props.canEdit && props.screen.securityPolicy.fieldOverrideSet(key, overridden)
          }
          onPreferredFactorMove={(factor, direction) =>
            props.canEdit && props.screen.securityPolicy.preferredFactorMove(factor, direction)
          }
          onRequiredMfaInput={(value) => props.canEdit && props.screen.securityPolicy.requiredMfaSet(value)}
          order={props.screen.securityPolicy.effectivePreferredFactorOrder()}
          requiredMfa={props.screen.securityPolicy.effectiveRequiredMfa()}
          scope={props.screen.policyScope()}
          validationMessage={props.screen.policyValidationMessage()}
        />
      </AuthenticatedSettingsGrid>
    </OrganizationAdminState>
  )
}
