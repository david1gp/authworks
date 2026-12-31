import { join } from "node:path"

type UiDirectoryCandidatesResolveInput = {
  readonly appRoot: string | undefined
  readonly cwd: string
  readonly moduleDirectory: string
}

export function uiDirectoryCandidatesResolve(input: UiDirectoryCandidatesResolveInput): string[] {
  const appRoot = input.appRoot?.trim()
  if (appRoot) return [join(appRoot, "dist/ui")]
  if (input.moduleDirectory.startsWith("/$bunfs")) return [join(input.cwd, "dist/ui")]
  return [
    join(input.moduleDirectory, "../ui"),
    join(input.moduleDirectory, "../../../dist/ui"),
    join(input.cwd, "dist/ui"),
  ]
}
