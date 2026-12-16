import { For } from "solid-js"
import { ThemeButton } from "#ui/interactive/theme/ThemeButton.jsx"
import { AuthenticatedThemeToggle } from "../../../ui/authenticated/AuthenticatedThemeToggle.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import { LanguageSelector } from "../../../ui/i18n/ui/LanguageSelector.js"

const demoHeaderLinks = [
  { href: "/demo/login", label: () => messageTranslate("demo.nav.login") },
  { href: "/demo/account", label: () => messageTranslate("demo.nav.account") },
  { href: "/demo/invitations", label: () => messageTranslate("shell.nav.invitations") },
  { href: "/demo/consent", label: () => messageTranslate("shell.nav.applicationConsent") },
  { href: "/demo/admin/users", label: () => messageTranslate("demo.nav.admin") },
  { href: "/demo/emails", label: () => messageTranslate("demo.nav.emails") },
] as const

/** Compact top bar of the demo pages that have no application shell: brand, section links, preferences. */
export function DemoHeader() {
  return (
    <header class="sticky top-0 z-10 border-b border-border-subtle bg-background">
      <div class="flex h-11 items-center justify-between gap-3 px-4 md:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <a class="text-sm font-semibold" href="/demo">
            {messageTranslate("app.name")}
          </a>
          <span class="hidden text-sm text-muted-foreground sm:block">{messageTranslate("demo.nav.hub")}</span>
        </div>
        <div class="flex min-w-0 items-center gap-1 sm:gap-2">
          <nav aria-label={messageTranslate("demo.nav.label")} class="hidden items-center gap-0.5 md:flex">
            <For each={demoHeaderLinks}>
              {(link) => (
                <a
                  class="rounded-control px-2 py-1 text-sm text-muted-foreground hover:bg-hover hover:text-foreground"
                  href={link.href}
                >
                  {link.label()}
                </a>
              )}
            </For>
          </nav>
          <LanguageSelector class="authenticated-language-selector" />
          <AuthenticatedThemeToggle class="hidden sm:flex" />
          <ThemeButton class="size-8 shrink-0 p-0 sm:hidden" />
        </div>
      </div>
    </header>
  )
}
