import { englishCatalog } from "../../../ui/i18n/model/englishCatalog.js"
import type { MessageKey } from "../../../ui/i18n/model/messageKeySchema.js"

export function demoAdminScenarioMessageKeyGet(
  scenarioKey: string,
  kind: "description" | "title",
): MessageKey | undefined {
  const candidate = `demo.admin.scenario.${scenarioKey.replaceAll("-", "_")}.${kind}` as MessageKey
  return candidate in englishCatalog ? candidate : undefined
}
