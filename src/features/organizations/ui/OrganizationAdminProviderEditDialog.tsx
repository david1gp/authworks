import { mdiAutorenew } from "@adaptive-ds/mdi/mdiAutorenew.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { Show } from "solid-js"
import { Label } from "#ui/input/label/Label.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedDialog } from "../../../ui/authenticated/AuthenticatedDialog.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { ExternalIdentityProvider } from "../../externalIdentities/public/externalIdentityProviderSchema.js"
import { OrganizationAdminRefusalNotice } from "./OrganizationAdminRefusalNotice.js"
import type { OrganizationAdminProviderEditDraft } from "./organizationAdminProviderEditRequestBuild.js"

/**
 * Edit dialog for one identity provider. It is open exactly while an edit draft exists: the draft is created when
 * editing starts and cleared on cancel, close, or a successful save.
 */
export function OrganizationAdminProviderEditDialog(props: {
  readonly edit: OrganizationAdminProviderEditDraft | undefined
  readonly onInput: (
    provider: ExternalIdentityProvider,
    key: "appleKeyId" | "appleTeamId" | "clientId" | "displayName" | "issuer" | "redirectUri" | "scopesText",
    value: string,
  ) => void
  readonly onReset: (providerId: string) => void
  readonly onSecretInput: (providerId: string, value: string) => void
  readonly onSecretRotate: (providerId: string) => void
  readonly onSubmit: (provider: ExternalIdentityProvider) => void
  readonly pending: boolean
  readonly provider: ExternalIdentityProvider
  readonly secret: string
  /** A refused save, shown inside the dialog so it stays open for a retry. */
  readonly refusal?: ProductionErrorDetailValue
  readonly validationMessage?: string
}) {
  const provider = props.provider
  return (
    <AuthenticatedDialog
      onOpenChange={(next) => {
        if (!next) props.onReset(provider.id)
      }}
      open={props.edit !== undefined}
      title={provider.displayName}
    >
      <div class="grid gap-4">
        <form
          class="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            props.onSubmit(provider)
          }}
        >
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="grid min-w-0 gap-1">
              <Label class="text-sm font-medium" for={`provider-${provider.id}-display-name`}>
                {messageTranslate("admin.organizations.providers.displayName")}
              </Label>
              <AuthenticatedInput
                id={`provider-${provider.id}-display-name`}
                onInput={(event) => props.onInput(provider, "displayName", event.currentTarget.value)}
                value={props.edit?.displayName ?? provider.displayName}
              />
            </div>
            <div class="grid min-w-0 gap-1">
              <Label class="text-sm font-medium" for={`provider-${provider.id}-client-id`}>
                {messageTranslate("admin.organizations.providers.clientId")}
              </Label>
              <AuthenticatedInput
                id={`provider-${provider.id}-client-id`}
                onInput={(event) => props.onInput(provider, "clientId", event.currentTarget.value)}
                value={props.edit?.clientId ?? provider.clientId}
              />
            </div>
            <div class="grid min-w-0 gap-1 sm:col-span-2">
              <Label class="text-sm font-medium" for={`provider-${provider.id}-redirect-uri`}>
                {messageTranslate("admin.organizations.providers.redirectUri")}
              </Label>
              <AuthenticatedInput
                id={`provider-${provider.id}-redirect-uri`}
                onInput={(event) => props.onInput(provider, "redirectUri", event.currentTarget.value)}
                placeholder={messageTranslate("common.urlPlaceholder")}
                value={props.edit?.redirectUri ?? provider.redirectUri}
              />
            </div>
            <Show when={provider.type === "oidc"}>
              <div class="grid min-w-0 gap-1 sm:col-span-2">
                <Label class="text-sm font-medium" for={`provider-${provider.id}-issuer`}>
                  {messageTranslate("admin.organizations.providers.issuer")}
                </Label>
                <AuthenticatedInput
                  id={`provider-${provider.id}-issuer`}
                  onInput={(event) => props.onInput(provider, "issuer", event.currentTarget.value)}
                  placeholder={messageTranslate("common.urlPlaceholder")}
                  value={props.edit?.issuer ?? provider.issuer ?? ""}
                />
                <p class="text-xs text-muted-foreground">
                  {messageTranslate("admin.organizations.providers.issuerHint")}
                </p>
              </div>
            </Show>
            <Show when={provider.type === "apple"}>
              <div class="grid min-w-0 gap-1">
                <Label class="text-sm font-medium" for={`provider-${provider.id}-apple-team-id`}>
                  {messageTranslate("admin.organizations.providers.appleTeamId")}
                </Label>
                <AuthenticatedInput
                  autocomplete="off"
                  id={`provider-${provider.id}-apple-team-id`}
                  onInput={(event) => props.onInput(provider, "appleTeamId", event.currentTarget.value)}
                  value={props.edit?.appleTeamId ?? provider.appleTeamId ?? ""}
                />
                <p class="text-xs text-muted-foreground">
                  {messageTranslate("admin.organizations.providers.appleTeamIdHint")}
                </p>
              </div>
              <div class="grid min-w-0 gap-1">
                <Label class="text-sm font-medium" for={`provider-${provider.id}-apple-key-id`}>
                  {messageTranslate("admin.organizations.providers.appleKeyId")}
                </Label>
                <AuthenticatedInput
                  autocomplete="off"
                  id={`provider-${provider.id}-apple-key-id`}
                  onInput={(event) => props.onInput(provider, "appleKeyId", event.currentTarget.value)}
                  value={props.edit?.appleKeyId ?? provider.appleKeyId ?? ""}
                />
                <p class="text-xs text-muted-foreground">
                  {messageTranslate("admin.organizations.providers.appleKeyIdHint")}
                </p>
              </div>
            </Show>
            <div class="grid min-w-0 gap-1 sm:col-span-2">
              <Label class="text-sm font-medium" for={`provider-${provider.id}-scopes`}>
                {messageTranslate("admin.organizations.providers.scopes")}
              </Label>
              <AuthenticatedInput
                id={`provider-${provider.id}-scopes`}
                onInput={(event) => props.onInput(provider, "scopesText", event.currentTarget.value)}
                value={props.edit?.scopesText ?? provider.scopes.join(", ")}
              />
              <p class="text-xs text-muted-foreground">
                {messageTranslate("admin.organizations.providers.scopesHint")}
              </p>
            </div>
          </div>

          <Show when={props.refusal}>{(detail) => <OrganizationAdminRefusalNotice detail={detail()} />}</Show>
          <Show when={props.validationMessage}>
            {(message) => <AuthenticatedNotice message={message()} tone="danger" />}
          </Show>
          <div class="flex flex-wrap justify-end gap-2">
            <AuthenticatedButton onClick={() => props.onReset(provider.id)} type="button" variant="outline">
              {messageTranslate("common.cancel")}
            </AuthenticatedButton>
            <AuthenticatedButton disabled={props.pending} icon={mdiContentSave} type="submit" variant="filledBlue">
              {messageTranslate("admin.organizations.providers.save")}
            </AuthenticatedButton>
          </div>
        </form>

        <div class="grid items-end gap-2 border-t border-line-subtle pt-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div class="grid min-w-0 gap-1">
            <Label class="text-sm font-medium" for={`provider-secret-${provider.id}`}>
              {messageTranslate("admin.organizations.providers.clientSecret")}
            </Label>
            <AuthenticatedInput
              autocomplete="off"
              id={`provider-secret-${provider.id}`}
              onInput={(event) => props.onSecretInput(provider.id, event.currentTarget.value)}
              type="password"
              value={props.secret}
            />
            <p class="text-xs text-muted-foreground">
              {messageTranslate("admin.organizations.providers.secretWriteOnly")}
            </p>
          </div>
          <AuthenticatedButton
            disabled={props.pending || props.secret.length === 0}
            icon={mdiAutorenew}
            onClick={() => props.onSecretRotate(provider.id)}
            variant="outline"
          >
            {messageTranslate("admin.organizations.providers.rotateSecret")}
          </AuthenticatedButton>
        </div>
      </div>
    </AuthenticatedDialog>
  )
}
