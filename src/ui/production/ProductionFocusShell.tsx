import { ThemeButton } from "#ui/interactive/theme/ThemeButton.jsx"
import { AuthenticatedBrandMark } from "../authenticated/AuthenticatedBrandMark.js"
import { AuthenticatedThemeToggle } from "../authenticated/AuthenticatedThemeToggle.js"
import { messageTranslate } from "../i18n/model/messageTranslate.js"
import { LanguageSelector } from "../i18n/ui/LanguageSelector.js"
import { productionFocusShellStateCreate } from "./productionFocusShellStateCreate.js"
import { type JSX } from "@solidjs/web"

export function ProductionFocusShell(props: { readonly children: JSX.Element; readonly title: string }) {
  const state = productionFocusShellStateCreate()
  return (
    <div class="authenticated-focus-canvas relative flex min-h-dvh items-center justify-center px-3 py-16 text-foreground sm:px-6">
      <header class="absolute end-3 top-3 flex items-center gap-2 sm:end-4">
        <LanguageSelector class="authenticated-language-selector" />
        <AuthenticatedThemeToggle class="hidden sm:flex" />
        <ThemeButton class="size-8 shrink-0 p-0 sm:hidden" />
      </header>
      <main class="w-full max-w-md" data-shell="focus">
        <div class="overflow-hidden rounded-panel border border-border-subtle bg-background">
          <header class="flex items-center gap-2.5 border-b border-border-subtle px-5 py-3">
            <AuthenticatedBrandMark />
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold">{messageTranslate("app.name")}</p>
              <p class="truncate text-xs text-muted-foreground">{state.realmLabel()}</p>
            </div>
          </header>
          <div class="px-5 py-4">
            <h1 class="mb-3 text-xl font-semibold tracking-tight">{props.title}</h1>
            {props.children}
          </div>
        </div>
        <p class="mt-3 text-center text-xs text-muted-foreground">{messageTranslate("app.tagline")}</p>
      </main>
    </div>
  )
}
