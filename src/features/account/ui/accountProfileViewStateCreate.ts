import { authenticatedSelectStateCreate } from "../../../ui/authenticated/authenticatedSelectStateCreate.js"
import { languagesSupported } from "../../../ui/i18n/model/languagesSupported.js"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { ProductionErrorDetailValue } from "../../../ui/production/productionErrorDetailValueSchema.js"
import { accountViewBoundaryStateGet } from "./accountViewBoundaryStateGet.js"
import type { AccountViewStatus } from "./accountViewStatusSchema.js"

export function accountProfileViewStateCreate(options: {
  readonly status: () => AccountViewStatus
  readonly errorDetail: () => ProductionErrorDetailValue | undefined
  readonly firstName: () => string
  readonly lastName: () => string
  readonly displayName: () => string
  readonly nickName: () => string
  readonly preferredLanguage: () => string
}) {
  const personalSummary = () =>
    [options.firstName(), options.lastName()].filter(Boolean).join(" ") || options.displayName()
  return {
    genderSelect: authenticatedSelectStateCreate(),
    boundary: () => accountViewBoundaryStateGet(options.status(), options.errorDetail()),
    personalSummary,
    /** Read-only facts of the personal information tile, derived from the live form values. */
    personalFacts: () => {
      const nickName = options.nickName().trim()
      const language = languagesSupported.find((item) => item.code === options.preferredLanguage())?.nativeName
      return [
        personalSummary() || messageTranslate("account.profile.notSet"),
        ...(nickName.length > 0 ? [messageTranslate("account.facts.nickName", { nickName })] : []),
        ...(language === undefined ? [] : [language]),
      ]
    },
  }
}
