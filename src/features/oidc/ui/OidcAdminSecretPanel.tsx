import { mdiCheck } from "@adaptive-ds/mdi/mdiCheck.js"
import { mdiContentCopy } from "@adaptive-ds/mdi/mdiContentCopy.js"
import { Show } from "solid-js"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { oidcAdminSecretPanelStateCreate } from "./oidcAdminSecretPanelStateCreate.js"

export function OidcAdminSecretPanel(props: {
  readonly clientName: string
  readonly kind: "created" | "rotated"
  readonly onAcknowledge: () => void
  readonly secret: string
}) {
  const state = oidcAdminSecretPanelStateCreate({
    onAcknowledge: () => props.onAcknowledge(),
    secret: () => props.secret,
  })

  return (
    <article
      aria-live="polite"
      class="grid min-w-0 gap-4 rounded-panel border border-warning/45 bg-warning-soft px-5 py-4 shadow-panel"
      data-one-time-secret="oidc-client"
    >
      <div class="grid min-w-0 gap-0.5">
        <h2 class="text-sm font-semibold tracking-tight">
          {props.kind === "created"
            ? messageTranslate("admin.oidc.secret.createdTitle")
            : messageTranslate("admin.oidc.secret.rotatedTitle")}
        </h2>
        <p class="text-xs text-warning">{messageTranslate("admin.oidc.secret.once", { client: props.clientName })}</p>
      </div>
      <code
        class="block max-w-full break-all rounded-control border border-line bg-surface px-2 py-1.5 font-mono text-xs leading-5"
        data-secret-value
      >
        {props.secret}
      </code>
      <div class="flex flex-wrap items-center gap-2">
        <AuthenticatedButton icon={mdiContentCopy} onClick={state.copy} variant="outline">
          {messageTranslate("admin.oidc.secret.copy")}
        </AuthenticatedButton>
        <AuthenticatedButton
          disabled={!state.copied() && !state.copyFailed()}
          icon={mdiCheck}
          onClick={state.acknowledge}
          variant="filledBlue"
        >
          {messageTranslate("admin.oidc.secret.acknowledge")}
        </AuthenticatedButton>
        <Show when={state.copied()}>
          <span class="text-xs font-medium text-success" role="status">
            {messageTranslate("admin.oidc.secret.copied")}
          </span>
        </Show>
        <Show when={state.copyFailed()}>
          <span class="text-xs font-medium text-danger" role="alert">
            {messageTranslate("admin.oidc.secret.copyFailed")}
          </span>
        </Show>
      </div>
    </article>
  )
}
