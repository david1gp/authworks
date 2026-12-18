import { mdiCancel } from "@adaptive-ds/mdi/mdiCancel.js"
import { mdiPencil } from "@adaptive-ds/mdi/mdiPencil.js"
import { mdiToggleSwitch } from "@adaptive-ds/mdi/mdiToggleSwitch.js"
import { Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedEntityCard } from "../../../ui/authenticated/AuthenticatedEntityCard.js"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import type { ExternalIdentityProvider } from "../../externalIdentities/public/externalIdentityProviderSchema.js"
import { ExternalIdentityIcon } from "../../externalIdentities/ui/ExternalIdentityIcon.js"
import { OrganizationAdminProviderEditDialog } from "./OrganizationAdminProviderEditDialog.js"
import type { OrganizationAdminProviderEditDraft } from "./organizationAdminProviderEditRequestBuild.js"

type ProviderEditKey =
  "appleKeyId" | "appleTeamId" | "clientId" | "displayName" | "issuer" | "redirectUri" | "scopesText"

function FactRow(props: { readonly label: string; readonly mono?: boolean; readonly value: string }) {
  return (
    <>
      <dt class="text-muted-foreground">{props.label}</dt>
      <dd class={props.mono ? "min-w-0 truncate font-mono" : "min-w-0 truncate"} title={props.value}>
        {props.value}
      </dd>
    </>
  )
}

/** Card for one identity provider: identity, status, key facts and the card's actions. */
export function OrganizationAdminProviderCard(props: {
  readonly edit: OrganizationAdminProviderEditDraft | undefined
  readonly onDisable: (providerId: string, displayName: string) => void
  readonly onEditBegin: (provider: ExternalIdentityProvider) => void
  readonly onEditInput: (provider: ExternalIdentityProvider, key: ProviderEditKey, value: string) => void
  readonly onEditReset: (providerId: string) => void
  readonly onEditSubmit: (provider: ExternalIdentityProvider) => void
  readonly onEnabledToggle: (provider: ExternalIdentityProvider) => void
  readonly onSecretInput: (providerId: string, value: string) => void
  readonly onSecretRotate: (providerId: string) => void
  readonly pending: boolean
  readonly provider: ExternalIdentityProvider
  readonly secret: string
  /** A refused save of the edit dialog, shown inside it. */
  readonly refusal?: ProductionErrorDetailValue
  readonly validationMessage?: string
}) {
  return (
    <AuthenticatedEntityCard
      entityId={props.provider.id}
      footer={
        <div class="flex flex-wrap items-center gap-1.5 border-t border-line-subtle pt-2">
          <AuthenticatedButton
            disabled={props.pending}
            icon={mdiToggleSwitch}
            onClick={() => props.onEnabledToggle(props.provider)}
            variant="outline"
          >
            {props.provider.enabled ? messageTranslate("common.disable") : messageTranslate("common.enable")}
          </AuthenticatedButton>
          <span class="ms-auto flex items-center gap-0.5">
            <AuthenticatedIconButton
              icon={mdiPencil}
              label={messageTranslate("admin.roles.edit")}
              onClick={() => props.onEditBegin(props.provider)}
            />
            <Show when={props.provider.enabled}>
              <AuthenticatedIconButton
                disabled={props.pending}
                icon={mdiCancel}
                label={messageTranslate("admin.organizations.providers.disable")}
                onClick={() => props.onDisable(props.provider.id, props.provider.displayName)}
                tone="danger"
              />
            </Show>
          </span>
        </div>
      }
      label={props.provider.displayName}
      leading={
        <span class="grid size-8 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
          <ExternalIdentityIcon class="size-4" type={props.provider.type} />
        </span>
      }
      title={
        <h3 class="truncate text-sm font-semibold" title={props.provider.displayName}>
          {props.provider.displayName}
        </h3>
      }
    >
      <div class="flex flex-wrap items-center gap-1.5">
        <AuthenticatedStatus label={props.provider.type} tone="neutral" />
        <AuthenticatedStatus
          label={props.provider.enabled ? messageTranslate("common.enabled") : messageTranslate("common.disabled")}
          tone={props.provider.enabled ? "success" : "warning"}
        />
      </div>
      <dl class="mb-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
        <FactRow
          label={messageTranslate("admin.organizations.providers.clientId")}
          mono
          value={props.provider.clientId}
        />
        <Show when={props.provider.type === "oidc" && props.provider.issuer}>
          {(issuer) => <FactRow label={messageTranslate("admin.organizations.providers.issuer")} value={issuer()} />}
        </Show>
        <Show when={props.provider.scopes.length > 0}>
          <FactRow
            label={messageTranslate("admin.organizations.providers.scopes")}
            value={props.provider.scopes.join(", ")}
          />
        </Show>
      </dl>
      <OrganizationAdminProviderEditDialog
        edit={props.edit}
        onInput={props.onEditInput}
        onReset={props.onEditReset}
        onSecretInput={props.onSecretInput}
        onSecretRotate={props.onSecretRotate}
        onSubmit={props.onEditSubmit}
        pending={props.pending}
        provider={props.provider}
        secret={props.secret}
        refusal={props.refusal}
        validationMessage={props.validationMessage}
      />
    </AuthenticatedEntityCard>
  )
}
