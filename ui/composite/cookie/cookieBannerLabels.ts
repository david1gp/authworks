import type { ConsentCategory } from "./consent/consentTypes.js"

export type CookieCategoryLabels = {
  title: string
  description: string
  tools: string
}

export type OptionalCategory = CookieCategoryLabels & { id: ConsentCategory }

export type CookieBannerLabels = {
  defaultTitle: string
  settingsTitle: string
  defaultDescription: string
  settingsDescription: string
  necessary: CookieCategoryLabels
  optionalCategories: OptionalCategory[]
  servicesLabel: string
  enabledSuffix: string
  disabledSuffix: string
  rejectAll: string
  customize: string
  saveSelection: string
  acceptAll: string
  privacyLabel: string
  imprintLabel: string
  footerNote: string
  settingsButton: string
}

export const defaultCookieBannerLabels: CookieBannerLabels = {
  defaultTitle: "Website optimal nutzen?",
  settingsTitle: "Cookie-Einstellungen",
  defaultDescription:
    "Mit Ihrer Zustimmung können wir die Nutzung analysieren und unsere Angebote relevanter machen. Notwendige Technologien bleiben immer aktiv.",
  settingsDescription:
    "Wählen Sie aus, welche optionalen Dienste wir nutzen dürfen. Sie können Ihre Entscheidung jederzeit ändern.",
  necessary: {
    title: "Notwendige Technologien",
    description: "Erforderlich für Sicherheit, Seitenauslieferung und das Speichern Ihrer Auswahl.",
    tools: "Consent-Speicherung, Session-Funktionen",
  },
  optionalCategories: [
    {
      id: "statistics",
      title: "Statistik",
      description: "Hilft uns zu verstehen, wie die Website genutzt wird, um Inhalte und Technik zu verbessern.",
      tools: "Google Analytics 4",
    },
    {
      id: "marketing",
      title: "Marketing",
      description: "Misst Kampagnen und spielt Angebote relevanter aus.",
      tools: "Google Ads, Remarketing",
    },
  ],
  servicesLabel: "Dienste:",
  enabledSuffix: "aktiviert",
  disabledSuffix: "deaktiviert",
  rejectAll: "Nur notwendige",
  customize: "Auswahl anpassen",
  saveSelection: "Auswahl speichern",
  acceptAll: "Alle akzeptieren",
  privacyLabel: "Datenschutzerklärung",
  imprintLabel: "Impressum",
  footerNote: "Keine optionalen Dienste ohne Zustimmung.",
  settingsButton: "Cookie-Einstellungen",
}
