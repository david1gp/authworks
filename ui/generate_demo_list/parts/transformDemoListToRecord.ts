export function transformDemoListToRecord(given: Record<string, string[]>): Record<string, Record<string, string>> {
  const result: Record<string, Record<string, string>> = {}

  for (const [key, filePaths] of Object.entries(given)) {
    const componentMap: Record<string, string> = {}

    for (const filePath of filePaths) {
      const filename = filePath.split("/").pop()
      if (!filename) continue

      const componentName = filename.replace(/\.tsx?$/, "")

      componentMap[componentName] = componentName
    }

    result[key] = componentMap
  }

  return result
}
