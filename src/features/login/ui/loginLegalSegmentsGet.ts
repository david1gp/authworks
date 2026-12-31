import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"

export type LoginLegalSegment =
  { readonly kind: "text"; readonly value: string } | { readonly kind: "privacy" | "terms"; readonly value: string }

const termsToken = "[[terms]]"
const privacyToken = "[[privacy]]"

export function loginLegalSegmentsGet(): readonly LoginLegalSegment[] {
  const sentence = messageTranslate("login.common.legal", { privacy: privacyToken, terms: termsToken })
  return sentence
    .split(/(\[\[terms\]\]|\[\[privacy\]\])/)
    .filter((part) => part.length > 0)
    .map((part) =>
      part === termsToken
        ? { kind: "terms" as const, value: messageTranslate("login.common.terms") }
        : part === privacyToken
          ? { kind: "privacy" as const, value: messageTranslate("login.common.privacy") }
          : { kind: "text" as const, value: part },
    )
}
