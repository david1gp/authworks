import { join } from "node:path"

type UiDirectoryCandidatesResolveInput = {
  readonly appRoot: string | undefined
  readonly cwd: string
  readonly moduleDirectory: string
}

/**
 * Candidate directories for the built UI, in priority order.
 * `APP_ROOT` wins; inside a compiled Bun `.aot` the module directory is the virtual `/$bunfs`, so only the
 * working directory (the release root) is used there; otherwise the module-relative paths come first as before.
 */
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
