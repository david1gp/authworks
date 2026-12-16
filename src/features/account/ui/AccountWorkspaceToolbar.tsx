import { mdiLogout } from "@adaptive-ds/mdi/mdiLogout.js"
import { Show } from "solid-js"
import { ThemeButton } from "#ui/interactive/theme/ThemeButton.jsx"
import { AuthenticatedIconButton } from "../../../ui/authenticated/AuthenticatedIconButton.js"
import { AuthenticatedThemeToggle } from "../../../ui/authenticated/AuthenticatedThemeToggle.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { LanguageSelector } from "../../../ui/i18n/ui/LanguageSelector.js"

/** Language, theme, administration and sign-out controls shown in the account page header. */
export function AccountWorkspaceToolbar(props: {
  readonly administrationHref?: string | undefined
  readonly userLabel?: string
}) {
  return (
    <div class="flex shrink-0 flex-wrap items-center gap-2" data-account-toolbar>
      <Show when={props.administrationHref}>
        {(href) => (
          <a class="rounded-control px-2 py-1 text-sm text-accent hover:bg-hover" href={href()}>
            {messageTranslate("admin.navigation.label")}
          </a>
        )}
      </Show>
      <LanguageSelector class="authenticated-language-selector" />
      <AuthenticatedThemeToggle class="hidden sm:inline-flex" />
      <div class="flex items-center sm:hidden">
        <ThemeButton />
      </div>
      <AuthenticatedIconButton href="/login/logout" icon={mdiLogout} label={messageTranslate("common.signOut")} />
    </div>
  )
}
