import { runCmdAsync } from "#utils/bun/runCmdAsync.js"

export async function formatGeneratedCodeFile(outputPath: string) {
  const cmd = `bun fmt --no-script ${outputPath}`.split(" ")
  return runCmdAsync(cmd)
}
