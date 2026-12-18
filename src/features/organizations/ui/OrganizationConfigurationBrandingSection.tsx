import { mdiChevronDown } from "@adaptive-ds/mdi/mdiChevronDown.js"
import { mdiContentSave } from "@adaptive-ds/mdi/mdiContentSave.js"
import { mdiRestore } from "@adaptive-ds/mdi/mdiRestore.js"
import { For, Show } from "solid-js"
import { Icon } from "#ui/static/icon/Icon.jsx"
import { AuthenticatedButton } from "../../../ui/authenticated/AuthenticatedButton.js"
import { AuthenticatedInput } from "../../../ui/authenticated/AuthenticatedInput.js"
import { AuthenticatedNotice } from "../../../ui/authenticated/AuthenticatedNotice.js"
import { AuthenticatedSection } from "../../../ui/authenticated/AuthenticatedSection.js"
import { AuthenticatedStatus } from "../../../ui/authenticated/AuthenticatedStatus.js"
import { authenticatedControlClasses } from "../../../ui/authenticated/authenticatedControlClasses.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { OrganizationAdminNotice } from "./OrganizationAdminNotice.js"
import { OrganizationAdminState } from "./OrganizationAdminState.js"
import { OrganizationConfigurationField } from "./OrganizationConfigurationField.js"
import { OrganizationConfigurationPreviewCard } from "./OrganizationConfigurationPreviewCard.js"
import type {
  OrganizationConfigurationBrandingState,
  OrganizationConfigurationThemeColorKey,
  OrganizationConfigurationThemeKey,
} from "./organizationConfigurationBrandingStateCreate.js"

const colorFields = [
  { key: "primaryColor", labelKey: "admin.organizations.branding.primary" },
  { key: "backgroundColor", labelKey: "admin.organizations.branding.background" },
  { key: "fontColor", labelKey: "admin.organizations.branding.font" },
  { key: "warnColor", labelKey: "admin.organizations.branding.warn" },
] as const satisfies readonly { key: OrganizationConfigurationThemeColorKey; labelKey: string }[]

type ThemeMode = "dark" | "light" | "system"

/** Branding section: compact multi-column forms beside a sticky live preview, with a sticky save bar. */
export function OrganizationConfigurationBrandingSection(props: {
  readonly branding: OrganizationConfigurationBrandingState
  readonly canEdit: boolean
  readonly notice?: string
  readonly refusal?: ProductionErrorDetailValue
  readonly organizationName?: string
  readonly previewTheme: OrganizationConfigurationThemeKey
  readonly previewThemeSet: (theme: OrganizationConfigurationThemeKey) => void
  readonly reloading?: boolean
  readonly status: string
  readonly statusError?: string
  readonly statusRetry: () => void
}) {
  const state = props.branding
  const gridClass = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-3 gap-y-3"
  return (
    <OrganizationAdminState
      emptyDetail={messageTranslate("admin.organizations.configuration.brandingDescription")}
      error={props.statusError}
      onRetry={props.statusRetry}
      reloading={props.reloading}
      status={props.status as "empty" | "error" | "loading" | "ready"}
    >
      <OrganizationAdminNotice notice={props.notice} refusal={props.refusal} />
      <div class="grid min-w-0 items-start gap-3 xl:grid-cols-[minmax(0,1fr)_22rem] [&>*]:min-w-0">
        <div class="grid min-w-0 gap-3 [&>*]:min-w-0">
          <AuthenticatedSection
            description={messageTranslate("admin.configuration.brandingFormDescription")}
            padded
            title={messageTranslate("admin.configuration.brandingFormTitle")}
          >
            <form
              class="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                void state.save()
              }}
            >
              <div class="grid min-w-0 gap-x-6 gap-y-4 2xl:grid-cols-2 [&>*]:min-w-0">
                <For each={["light", "dark"] as const}>
                  {(theme) => (
                    <fieldset class="m-0 grid min-w-0 gap-3 border-0 p-0 [&>*]:min-w-0">
                      <legend class="mb-2 p-0 text-sm font-semibold">
                        {theme === "light"
                          ? messageTranslate("admin.configuration.themeLight")
                          : messageTranslate("admin.configuration.themeDark")}
                      </legend>
                      <div class={gridClass}>
                        <For each={colorFields}>
                          {(field) => {
                            const id = `configuration-branding-${theme}-${field.key}`
                            return (
                              <OrganizationConfigurationField for={id} label={messageTranslate(field.labelKey)}>
                                <div class="flex items-center gap-2">
                                  <input
                                    aria-label={messageTranslate(field.labelKey)}
                                    class={`${authenticatedControlClasses.input} max-w-9 shrink-0 cursor-pointer`}
                                    disabled={!props.canEdit}
                                    onInput={(event) =>
                                      state.themeColorSet(theme, field.key, event.currentTarget.value)
                                    }
                                    style={{ padding: "4px" }}
                                    type="color"
                                    value={state.themeColor(theme, field.key)}
                                  />
                                  <AuthenticatedInput
                                    class="min-w-0 font-mono text-xs"
                                    disabled={!props.canEdit}
                                    id={id}
                                    onInput={(event) =>
                                      state.themeColorSet(theme, field.key, event.currentTarget.value)
                                    }
                                    value={state.themeColor(theme, field.key)}
                                  />
                                </div>
                              </OrganizationConfigurationField>
                            )
                          }}
                        </For>
                      </div>
                      <div class="grid gap-3 sm:grid-cols-2">
                        <OrganizationConfigurationField
                          for={`configuration-branding-${theme}-logoUrl`}
                          label={messageTranslate("admin.organizations.branding.logoUrl")}
                        >
                          <AuthenticatedInput
                            disabled={!props.canEdit}
                            id={`configuration-branding-${theme}-logoUrl`}
                            onInput={(event) => state.themeAssetSet(theme, "logoUrl", event.currentTarget.value)}
                            placeholder={messageTranslate("common.urlPlaceholder")}
                            value={state.themeAsset(theme, "logoUrl")}
                          />
                        </OrganizationConfigurationField>
                        <OrganizationConfigurationField
                          for={`configuration-branding-${theme}-iconUrl`}
                          label={messageTranslate("admin.organizations.branding.iconUrl")}
                        >
                          <AuthenticatedInput
                            disabled={!props.canEdit}
                            id={`configuration-branding-${theme}-iconUrl`}
                            onInput={(event) => state.themeAssetSet(theme, "iconUrl", event.currentTarget.value)}
                            placeholder={messageTranslate("common.urlPlaceholder")}
                            value={state.themeAsset(theme, "iconUrl")}
                          />
                        </OrganizationConfigurationField>
                      </div>
                    </fieldset>
                  )}
                </For>
              </div>

              <div class="grid gap-3 border-t border-line-subtle pt-3 sm:grid-cols-2 xl:grid-cols-3">
                <OrganizationConfigurationField
                  for="configuration-branding-theme-mode"
                  label={messageTranslate("admin.organizations.branding.themeMode")}
                >
                  <div class="relative w-full min-w-0">
                    <select
                      class={`${authenticatedControlClasses.select} appearance-none pe-9`}
                      disabled={!props.canEdit}
                      id="configuration-branding-theme-mode"
                      onChange={(event) => state.themeModeSet(event.currentTarget.value as ThemeMode)}
                      value={state.themeMode()}
                    >
                      <option value="system">{messageTranslate("common.theme.system")}</option>
                      <option value="light">{messageTranslate("common.theme.light")}</option>
                      <option value="dark">{messageTranslate("common.theme.dark")}</option>
                    </select>
                    <Icon
                      class="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      path={mdiChevronDown}
                    />
                  </div>
                </OrganizationConfigurationField>
              </div>

              <Show when={state.colorError() !== undefined || state.urlError() !== undefined}>
                <AuthenticatedNotice
                  message={messageTranslate(
                    state.colorError() !== undefined
                      ? "admin.configuration.colorInvalid"
                      : "admin.organizations.providers.invalid",
                  )}
                  tone="danger"
                />
              </Show>
            </form>
          </AuthenticatedSection>

          <div class="grid min-w-0 items-start gap-3 lg:grid-cols-2 [&>*]:min-w-0">
            <AuthenticatedSection
              description={messageTranslate("admin.configuration.fontDescription")}
              padded
              title={messageTranslate("admin.configuration.fontTitle")}
            >
              <div class="grid gap-3">
                <OrganizationConfigurationField
                  for="configuration-branding-font-family"
                  label={messageTranslate("admin.configuration.fontFamily")}
                >
                  <AuthenticatedInput
                    disabled={!props.canEdit}
                    id="configuration-branding-font-family"
                    onInput={(event) => state.fontFamilySet(event.currentTarget.value)}
                    placeholder={messageTranslate("admin.configuration.fontFamilyPlaceholder")}
                    value={state.fontFamily()}
                  />
                </OrganizationConfigurationField>
                <OrganizationConfigurationField
                  for="configuration-branding-font-url"
                  label={messageTranslate("admin.configuration.fontUrl")}
                >
                  <AuthenticatedInput
                    disabled={!props.canEdit}
                    id="configuration-branding-font-url"
                    onInput={(event) => state.fontUrlSet(event.currentTarget.value)}
                    placeholder={messageTranslate("common.urlPlaceholder")}
                    value={state.fontUrl()}
                  />
                </OrganizationConfigurationField>
                <Show when={!state.urlValid(state.fontUrl())}>
                  <AuthenticatedNotice message={messageTranslate("admin.configuration.colorInvalid")} tone="danger" />
                </Show>
              </div>
            </AuthenticatedSection>

            <AuthenticatedSection
              description={messageTranslate("admin.configuration.legalDescription")}
              padded
              title={messageTranslate("admin.configuration.legalTitle")}
            >
              <div class="grid gap-3">
                <OrganizationConfigurationField
                  for="configuration-branding-privacy"
                  label={messageTranslate("admin.configuration.privacyUrl")}
                >
                  <AuthenticatedInput
                    disabled={!props.canEdit}
                    id="configuration-branding-privacy"
                    onInput={(event) => state.legalUrlSet("privacyUrl", event.currentTarget.value)}
                    placeholder={messageTranslate("common.urlPlaceholder")}
                    value={state.legalPrivacyUrl()}
                  />
                </OrganizationConfigurationField>
                <OrganizationConfigurationField
                  for="configuration-branding-terms"
                  label={messageTranslate("admin.configuration.termsUrl")}
                >
                  <AuthenticatedInput
                    disabled={!props.canEdit}
                    id="configuration-branding-terms"
                    onInput={(event) => state.legalUrlSet("termsUrl", event.currentTarget.value)}
                    placeholder={messageTranslate("common.urlPlaceholder")}
                    value={state.legalTermsUrl()}
                  />
                </OrganizationConfigurationField>
                <label
                  class="flex min-h-8 items-center gap-2.5 text-sm font-medium"
                  for="configuration-branding-watermark"
                >
                  <input
                    checked={state.watermark()}
                    class={authenticatedControlClasses.checkbox}
                    disabled={!props.canEdit}
                    id="configuration-branding-watermark"
                    onChange={state.watermarkToggle}
                    type="checkbox"
                  />
                  {messageTranslate("admin.configuration.watermark")}
                </label>
              </div>
            </AuthenticatedSection>
          </div>
        </div>

        <AuthenticatedSection
          actions={
            <div class="flex items-center gap-1.5">
              <AuthenticatedButton
                onClick={() => props.previewThemeSet("light")}
                variant={props.previewTheme === "light" ? "filledBlue" : "outline"}
              >
                {messageTranslate("admin.configuration.previewLight")}
              </AuthenticatedButton>
              <AuthenticatedButton
                onClick={() => props.previewThemeSet("dark")}
                variant={props.previewTheme === "dark" ? "filledBlue" : "outline"}
              >
                {messageTranslate("admin.configuration.previewDark")}
              </AuthenticatedButton>
            </div>
          }
          class="xl:sticky xl:top-14"
          description={messageTranslate("admin.configuration.previewDescription")}
          padded
          title={messageTranslate("admin.configuration.previewTitle")}
        >
          <OrganizationConfigurationPreviewCard
            branding={state.branding()}
            organizationName={props.organizationName ?? messageTranslate("app.name")}
            theme={props.previewTheme}
          />
        </AuthenticatedSection>
      </div>

      <Show when={state.dirty() && props.canEdit}>
        <div class="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-panel border border-line bg-background px-4 py-2 shadow-panel">
          <AuthenticatedStatus label={messageTranslate("admin.configuration.dirty")} tone="warning" />
          <div class="flex flex-wrap items-center gap-2">
            <AuthenticatedButton icon={mdiRestore} onClick={state.discard} variant="outline">
              {messageTranslate("admin.configuration.discard")}
            </AuthenticatedButton>
            <AuthenticatedButton icon={mdiContentSave} onClick={() => void state.save()} variant="filledBlue">
              {messageTranslate("common.save")}
            </AuthenticatedButton>
          </div>
        </div>
      </Show>
    </OrganizationAdminState>
  )
}
