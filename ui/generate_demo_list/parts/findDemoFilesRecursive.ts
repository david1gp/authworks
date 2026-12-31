import { readdir } from "node:fs/promises"
import { join } from "node:path"

export async function findDemoFilesRecursive(path: string): Promise<string[]> {
  const allDemoFiles: string[] = []

  const demoFilesInCurrentDir = await findDemoFilesInDir(path)
  allDemoFiles.push(...demoFilesInCurrentDir)

  const entries = await readdir(path, { withFileTypes: true })

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const subDirPath = join(path, entry.name)
      const demoFilesInSubDir = await findDemoFilesRecursive(subDirPath)
      allDemoFiles.push(...demoFilesInSubDir)
    }
  }

  return allDemoFiles
}

export async function findDemoFilesInDir(path: string): Promise<string[]> {
  const demoFiles = await readdir(path)
  const filtered = demoFiles
    .filter((file: string) => file.startsWith("Demo"))
    .filter((file: string) => file.endsWith(".ts") || file.endsWith(".tsx"))
    .map((file: string) => `${path}/${file}`)
  return filtered
}
