/** Serializable summary of a thrown value for console diagnostics. Never includes request or response bodies. */
export function productionErrorLogEntryCreate(error: unknown): {
  readonly message: string
  readonly name: string
  readonly stack?: string
} {
  if (error instanceof Error)
    return {
      message: error.message.slice(0, 500),
      name: error.name,
      ...(error.stack === undefined ? {} : { stack: error.stack.slice(0, 4000) }),
    }
  return { message: typeof error === "string" ? error.slice(0, 500) : "non-error thrown", name: typeof error }
}
