import { useLocation, useNavigate } from "@solidjs/router"
import type { Accessor } from "solid-js"
import * as v from "valibot"
import { messageTranslate } from "../../../ui/i18n/model/messageTranslate.js"
import type { AccountSecurityViewState } from "./accountSecurityViewState.js"

const recoveryDialogSchema = v.literal("open")

export function accountRecoveryCodesSectionStateCreate(security: Accessor<AccountSecurityViewState>) {
  const location = useLocation()
  const navigate = useNavigate()
  const remaining = () => security().methods().recoveryCodes.remaining
  const codesVisible = () => security().oneTimeCodes().length > 0
  const dialogOpen = () =>
    codesVisible() ||
    v.safeParse(recoveryDialogSchema, new URLSearchParams(location.search).get("accountRecoveryCodes")).success
  const dialogUrlSet = (open: boolean) => {
    const params = new URLSearchParams(location.search)
    if (open) params.set("accountRecoveryCodes", "open")
    else params.delete("accountRecoveryCodes")
    const search = params.toString()
    navigate(`${location.pathname}${search ? `?${search}` : ""}${location.hash}`, { replace: true, scroll: false })
  }
  const dialogOpenChange = (open: boolean) => {
    if (!open && (codesVisible() || security().pendingId() === "recovery:generate")) return
    dialogUrlSet(open)
  }
  const codesDismiss = () => {
    security().oneTimeCodesDismiss()
    dialogUrlSet(false)
  }

  return {
    backupDetail: () => messageTranslate("account.securityOverview.backupCodeCount", { count: remaining() }),
    backupLabel: () => messageTranslate("account.securityOverview.backupCodes"),
    codesDismiss,
    dialogOpen,
    dialogOpenChange,
    remaining,
    summaryFacts: () => [
      messageTranslate(
        remaining() === 1 ? "account.facts.backupCodeCountOne" : "account.securityOverview.backupCodeCount",
        {
          count: remaining(),
        },
      ),
    ],
    summaryStatus: () =>
      messageTranslate(remaining() > 0 ? "account.status.configured" : "account.status.notConfigured"),
    summaryTone: () => (remaining() > 0 ? ("success" as const) : ("danger" as const)),
    summaryValue: () => messageTranslate("account.securityOverview.backupCodeCount", { count: remaining() }),
  }
}
