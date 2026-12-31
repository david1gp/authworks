export function removeDemoObjectValueQuotes(input: string): string {
  const regex = /(\s*"[^"]+"\s*:\s*)"([^"]+)"(\s*)/g
  return input.replace(regex, "$1$2$3")
}
