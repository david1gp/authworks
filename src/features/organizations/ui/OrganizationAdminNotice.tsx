import { Show } from "solid-js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { OrganizationAdminRefusalNotice } from "./OrganizationAdminRefusalNotice.js"

const noticeKeys = {
  "branding-saved": "admin.organizations.branding.saved",
  "domain-claimed": "admin.organizations.domains.claimed",
  "domain-removed": "admin.organizations.domains.removed",
  "domain-verified": "admin.organizations.domains.verifyDone",
  "invitation-created": "admin.organizations.invitations.sent",
  "invitation-revoked": "admin.organizations.invitations.revoked",
  "metadata-removed": "admin.organizations.metadata.removed",
  "metadata-saved": "admin.organizations.metadata.saved",
  "membership-added": "admin.organizations.memberships.added",
  "membership-removed": "admin.organizations.memberships.removed",
  "membership-updated": "admin.organizations.memberships.updated",
  "organization-lifecycle": "admin.organizations.lifecycle.changed",
  "organization-renamed": "admin.organizations.renamed",
  "password-policy-saved": "admin.organizations.passwordPolicy.saved",
  "policy-saved": "admin.organizations.policy.saved",
  "provider-created": "admin.organizations.providers.created",
  "provider-disabled": "admin.organizations.providers.disabled",
  "provider-secret-rotated": "admin.organizations.providers.secretRotated",
  "provider-updated": "admin.organizations.providers.updated",
  "configuration-partial": "admin.configuration.partialUnavailable",
} as const satisfies Readonly<Record<string, MessageKey>>

/** Announces the outcome of the most recent organization administration mutation, and a refused one inline. */
export function OrganizationAdminNotice(props: {
  readonly notice?: string
  /** A refused action on the same screen, with its message, code, and request id. */
  readonly refusal?: ProductionErrorDetailValue
  readonly values?: Record<string, string>
}) {
  const key = () => noticeKeys[props.notice as keyof typeof noticeKeys]
  return (
    <>
      <Show when={key()}>
        {(messageKey) => <AuthenticatedNotice message={messageTranslate(messageKey(), props.values)} />}
      </Show>
      <Show when={props.refusal}>{(detail) => <OrganizationAdminRefusalNotice detail={detail()} />}</Show>
    </>
  )
}
