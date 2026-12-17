/** Console label written by `mailDevelopmentConfigurationCreate` when SMTP is disabled. */
export const e2eMailSinkMarker = "mail delivery disabled (dev)"

/**
 * Returns the newest console mail block addressed to `recipient` in the given log text. Each block
 * starts at the marker line and runs until the next marker, so a block carries its recipient line
 * and the rendered message body.
 */
export function e2eMailSinkBlockFind(logText: string, recipient: string): string | undefined {
  const blocks = logText.split(e2eMailSinkMarker).slice(1)
  const recipientLine = `recipient: ${JSON.stringify(recipient)}`
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index]
    if (block?.includes(recipientLine)) return block
  }
  return undefined
}
