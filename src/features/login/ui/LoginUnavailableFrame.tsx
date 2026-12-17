import { type JSX } from "@solidjs/web"
import { LanguageSelector } from "../../../ui/i18n/ui/LanguageSelector.js"
import { LoginThemeToggle } from "./LoginThemeToggle.js"
import { loginBackgroundNameGet } from "./loginBackgroundNameGet.js"
import { loginUnavailableFrameStateCreate } from "./loginUnavailableFrameStateCreate.js"
import "./loginPage.css"

/** Login shell used before or instead of realm discovery, when no branding is available yet. */
export function LoginUnavailableFrame(props: {
  readonly busy?: boolean
  readonly children: JSX.Element
  readonly unavailable?: boolean
}) {
  const state = loginUnavailableFrameStateCreate()
  return (
    <div
      class="login-page-shell login-page-shell-fallback"
      data-login-background={loginBackgroundNameGet(props.unavailable ? "unsupported" : "loading")}
      data-theme={state.effectiveTheme()}
      style={{
        "--brand-background": state.theme().backgroundColor,
        "--brand-font": state.theme().fontColor,
        "--brand-primary": state.theme().primaryColor,
        "--brand-warn": state.theme().warnColor,
      }}
    >
      <main class="login-frame">
        <section aria-busy={props.busy === undefined ? undefined : props.busy ? "true" : "false"} class="login-card">
          <div class="login-card-content">{props.children}</div>
        </section>
        <header class="login-controls">
          <LanguageSelector class="authenticated-language-selector login-language-selector" />
          <LoginThemeToggle disabled={false} options={state.themeOptions} />
        </header>
      </main>
    </div>
  )
}
