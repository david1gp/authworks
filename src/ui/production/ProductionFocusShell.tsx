import "../../features/login/ui/loginPage.css"
import { AuthenticatedBrandMark } from "../authenticated/AuthenticatedBrandMark.js"
import { AuthenticatedThemeToggle } from "../authenticated/AuthenticatedThemeToggle.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { LanguageSelector } from "../i18n/ui/LanguageSelector.js"
import { productionFocusShellStateCreate } from "./productionFocusShellStateCreate.js"
import { type JSX } from "@solidjs/web"

/** Centered card on the hosted-login backdrop (consent, invitations, guards); preferences sit below the card. */
export function ProductionFocusShell(props: { readonly children: JSX.Element; readonly title: string }) {
  const state = productionFocusShellStateCreate()
  return (
    <div class="login-page-shell login-page-shell-fallback" data-login-background="directory">
      <main class="login-frame" data-shell="focus">
        <section class="login-card">
          <header class="login-card-header">
            <AuthenticatedBrandMark />
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold">{messageTranslate("app.name")}</p>
              <p class="truncate text-xs text-muted-foreground">{state.realmLabel()}</p>
            </div>
          </header>
          <div class="login-card-content">
            <h1 class="mb-3 text-xl font-semibold tracking-tight">{props.title}</h1>
            {props.children}
          </div>
        </section>
        <p class="login-legal">{messageTranslate("app.tagline")}</p>
        <header class="login-controls">
          <LanguageSelector class="authenticated-language-selector login-language-selector" />
          <AuthenticatedThemeToggle />
        </header>
      </main>
    </div>
  )
}
