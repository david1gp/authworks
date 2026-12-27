import { For } from "solid-js"

/** Scopes and client details of an application-consent request, shared by the demo and production views. */
export function OidcConsentRequestSummary(props: {
  readonly clientId: string
  readonly clientIdLabel: string
  readonly redirectDescription: string
  readonly redirectUri: string
  readonly redirectUriLabel: string
  readonly scopeTitle: string
  readonly scopes: readonly string[]
}) {
  return (
    <div class="grid min-w-0 grid-cols-1 gap-3">
      <div class="grid gap-1.5">
        <h2 class="text-sm font-semibold">{props.scopeTitle}</h2>
        <ul aria-label={props.scopeTitle} class="flex flex-wrap gap-1.5">
          <For each={props.scopes}>
            {(scope) => <li class="rounded-control bg-muted px-2 py-1 font-mono text-xs">{scope}</li>}
          </For>
        </ul>
      </div>
      <dl class="grid grid-cols-1 gap-2 rounded-control border border-border-subtle bg-surface px-3 py-2 text-xs">
        <div>
          <dt class="font-semibold text-muted-foreground">{props.clientIdLabel}</dt>
          <dd class="break-all font-mono">{props.clientId}</dd>
        </div>
        <div>
          <dt class="font-semibold text-muted-foreground">{props.redirectUriLabel}</dt>
          <dd class="truncate font-mono" title={props.redirectUri}>
            {props.redirectUri}
          </dd>
        </div>
      </dl>
      <p class="text-xs text-muted-foreground [overflow-wrap:anywhere]">{props.redirectDescription}</p>
    </div>
  )
}
