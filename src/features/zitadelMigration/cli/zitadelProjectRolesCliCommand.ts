import { readFile } from "node:fs/promises"
import { zitadelConfigCreate } from "@adaptive-ds/zitadel-cli/config"
import { type ApplicationContext, buildCommand } from "@stricli/core"
import * as v from "valibot"
import { connectionProfileCliCentralFlags } from "../../connectionProfiles/cli/connectionProfileCliCentralFlags.js"
import { connectionProfileCliConnectionResolve } from "../../connectionProfiles/cli/connectionProfileCliConnectionResolve.js"
import { connectionProfileCliOutputRedact } from "../../connectionProfiles/cli/connectionProfileCliOutputRedact.js"
import { zitadelProjectRolesRun } from "../actions/zitadelProjectRolesRun.js"
import { zitadelProjectRolesSourceClientCreate } from "../client/zitadelProjectRolesSourceClientCreate.js"
import { zitadelProjectRolesTargetClientCreate } from "../client/zitadelProjectRolesTargetClientCreate.js"
import { zitadelProjectRolesTextMask } from "../domain/zitadelProjectRolesTextMask.js"
import { zitadelProjectRolesMappingSchema } from "../public/zitadelProjectRolesMappingSchema.js"

type ProjectRolesCliFlags = {
  readonly apply?: boolean
  readonly baseUrl?: string
  readonly envFile?: string
  readonly journal?: string
  readonly mapping: string
  readonly profile?: string
  readonly project?: string
  readonly realmId?: string
  readonly sourceProject?: readonly string[]
  readonly sourceUser?: readonly string[]
  readonly url?: string
  readonly zitadelProfile?: string
}

export const zitadelProjectRolesCliCommand = buildCommand({
  async func(this: ApplicationContext, flags: ProjectRolesCliFlags) {
    const secrets: string[] = []
    const errorWrite = (message: string) => {
      this.process.stderr.write(`${zitadelProjectRolesTextMask(connectionProfileCliOutputRedact(message, secrets))}\n`)
      this.process.exitCode = 1
    }
    if (flags.apply === true && flags.journal === undefined) return errorWrite("--apply requires --journal PATH.")
    if (flags.apply !== true && flags.journal !== undefined) return errorWrite("--journal requires --apply.")

    let mappingInput: unknown
    try {
      mappingInput = JSON.parse(await readFile(flags.mapping, "utf8"))
    } catch (_error) {
      return errorWrite("The mapping file could not be read as JSON.")
    }
    const mapping = v.safeParse(zitadelProjectRolesMappingSchema, mappingInput)
    if (!mapping.success) return errorWrite(`The mapping file is invalid: ${v.summarize(mapping.issues)}`)

    const connection = await connectionProfileCliConnectionResolve(flags, { environment: this.process.env })
    if (!connection.success) return errorWrite(connection.errorMessage)
    const { server, token } = connection.data
    const realmId = flags.realmId ?? connection.data.realmId
    if (token === undefined) return errorWrite("The Authworks profile has no administrator session token.")
    if (realmId === undefined)
      return errorWrite("Missing Authworks realm ID; set it in the profile or pass --realm-id.")
    secrets.push(token)

    const zitadel = await zitadelConfigCreate({
      ...(flags.zitadelProfile === undefined ? {} : { profile: flags.zitadelProfile }),
      env: this.process.env as Record<string, string | undefined>,
    })
    if (!zitadel.success) return errorWrite(`The ZITADEL connection is incomplete: ${zitadel.errorMessage}`)
    secrets.push(zitadel.data.token)

    const result = await zitadelProjectRolesRun({
      source: zitadelProjectRolesSourceClientCreate({ baseUrl: zitadel.data.baseUrl, token: zitadel.data.token }),
      target: zitadelProjectRolesTargetClientCreate({ baseUrl: server, realmId, token }),
      realmId,
      mapping: mapping.output,
      sourceUserIds: flags.sourceUser,
      sourceProjectIds: flags.sourceProject,
      ...(flags.apply === true && flags.journal !== undefined ? { apply: { journalPath: flags.journal } } : {}),
    })
    if (!result.success) return errorWrite(result.errorMessage)
    this.process.stdout.write(`${connectionProfileCliOutputRedact(JSON.stringify(result.data, null, 2), secrets)}\n`)
    this.process.exitCode = result.data.notApplied === 0 ? 0 : 1
  },
  parameters: {
    flags: {
      ...connectionProfileCliCentralFlags(),
      realmId: optionalTextFlag("Authworks realm ID", "REALM_ID"),
      zitadelProfile: optionalTextFlag("zitadel-cli profile used for reading", "NAME"),
      mapping: {
        brief: "JSON file mapping ZITADEL project and user IDs to Authworks IDs",
        kind: "parsed",
        parse: (value: string) => value,
        placeholder: "PATH",
      },
      sourceUser: repeatedFlag("Limit to this ZITADEL user ID (repeatable)"),
      sourceProject: repeatedFlag("Limit to this ZITADEL project ID (repeatable)"),
      apply: { brief: "Write the planned assignments; without it only a preview", kind: "boolean", optional: true },
      journal: optionalTextFlag("New journal file for --apply", "PATH"),
    },
  },
  docs: { brief: "Add users' ZITADEL project roles to Authworks (preview unless --apply)" },
})

function optionalTextFlag(brief: string, placeholder: string) {
  return {
    brief,
    kind: "parsed" as const,
    optional: true as const,
    parse: (value: string) => value,
    placeholder,
  }
}

function repeatedFlag(brief: string) {
  return {
    brief,
    kind: "parsed" as const,
    optional: true as const,
    variadic: true as const,
    parse: (value: string) => value,
    placeholder: "ID",
  }
}
