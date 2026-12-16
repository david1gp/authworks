import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { For, Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { authenticatedControlClasses } from "../../../ui/authenticated/authenticatedControlClasses.js"
import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { PasswordPolicy } from "../../passwords/public/passwordPolicySchema.js"

type ComplexityKey = "requireLowercase" | "requireNumber" | "requireSymbol" | "requireUppercase"

const complexityFields = [
  { key: "requireLowercase", labelKey: "admin.organizations.passwordPolicy.requireLowercase" },
  { key: "requireUppercase", labelKey: "admin.organizations.passwordPolicy.requireUppercase" },
  { key: "requireNumber", labelKey: "admin.organizations.passwordPolicy.requireNumber" },
  { key: "requireSymbol", labelKey: "admin.organizations.passwordPolicy.requireSymbol" },
] as const satisfies readonly { key: ComplexityKey; labelKey: MessageKey }[]

/** Realm password policy: complexity requirements and lockout limits for password sign-in. */
export function OrganizationAdminPasswordPolicyView(props: {
  readonly lockoutMinutes: number
  readonly onLockoutMinutesInput: (minutes: number) => void
  readonly onMaximumAttemptsInput: (value: number) => void
  readonly onMinimumLengthInput: (value: number) => void
  readonly onSubmit: (event: SubmitEvent) => void
  readonly onToggle: (key: ComplexityKey) => void
  readonly pending: boolean
  readonly policy: PasswordPolicy
  readonly validationMessage?: string
}) {
  return (
    <AuthenticatedSection
      description={messageTranslate("admin.organizations.passwordPolicy.description")}
      title={messageTranslate("admin.organizations.passwordPolicy.title")}
    >
      <form class="grid gap-3 px-4 py-3" onSubmit={props.onSubmit}>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-3">
          <div class="grid min-w-0 gap-1.5">
            <Label class="text-sm font-medium" for="password-policy-minimum-length">
              {messageTranslate("admin.organizations.passwordPolicy.minimumLength")}
            </Label>
            <AuthenticatedInput
              id="password-policy-minimum-length"
              inputmode="numeric"
              min={1}
              max={72}
              onInput={(event) => props.onMinimumLengthInput(Number(event.currentTarget.value))}
              type="number"
              value={props.policy.minimumLength}
            />
            <p class="text-xs text-muted-foreground">
              {messageTranslate("admin.organizations.passwordPolicy.minimumLengthHint")}
            </p>
          </div>
          <div class="grid min-w-0 gap-1.5">
            <Label class="text-sm font-medium" for="password-policy-maximum-attempts">
              {messageTranslate("admin.organizations.passwordPolicy.maximumAttempts")}
            </Label>
            <AuthenticatedInput
              id="password-policy-maximum-attempts"
              inputmode="numeric"
              min={1}
              max={100}
              onInput={(event) => props.onMaximumAttemptsInput(Number(event.currentTarget.value))}
              type="number"
              value={props.policy.maximumAttempts}
            />
            <p class="text-xs text-muted-foreground">
              {messageTranslate("admin.organizations.passwordPolicy.maximumAttemptsHint")}
            </p>
          </div>
          <div class="grid min-w-0 gap-1.5">
            <Label class="text-sm font-medium" for="password-policy-lockout-minutes">
              {messageTranslate("admin.organizations.passwordPolicy.lockoutMinutes")}
            </Label>
            <AuthenticatedInput
              id="password-policy-lockout-minutes"
              inputmode="numeric"
              min={1}
              onInput={(event) => props.onLockoutMinutesInput(Number(event.currentTarget.value))}
              type="number"
              value={props.lockoutMinutes}
            />
            <p class="text-xs text-muted-foreground">
              {messageTranslate("admin.organizations.passwordPolicy.lockoutMinutesHint")}
            </p>
          </div>
        </div>
        <div class="grid items-start gap-2 sm:flex sm:flex-wrap">
          <For each={complexityFields}>
            {(field) => (
              <label
                class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 rounded-control border border-line-subtle px-3 py-1.5 text-sm font-medium"
                for={`password-policy-${field.key}`}
              >
                <input
                  checked={props.policy[field.key]}
                  class={`${authenticatedControlClasses.checkbox} mt-0.5`}
                  id={`password-policy-${field.key}`}
                  onChange={() => props.onToggle(field.key)}
                  type="checkbox"
                />
                <span class="min-w-0">{messageTranslate(field.labelKey)}</span>
              </label>
            )}
          </For>
        </div>
        <Show when={props.validationMessage}>
          {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
        </Show>
        <div class="sticky bottom-0 z-10 flex justify-end border-t border-line-subtle bg-surface px-4 py-2">
          <AuthenticatedButton disabled={props.pending} icon={mdiContentSave} type="submit" variant="filledBlue">
            {messageTranslate("common.save")}
          </AuthenticatedButton>
        </div>
      </form>
    </AuthenticatedSection>
  )
}
