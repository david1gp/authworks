import { resultCreate } from "../../../platform/errors/resultCreate.js"
import type { MailDeliveryPort } from "../domain/mailDeliveryPort.js"
import type { EmailGeneratorServerConfiguration } from "./emailGeneratorServerConfiguration.js"

export function mailDevelopmentConfigurationCreate(publicOrigin: string): {
  emailGenerator: EmailGeneratorServerConfiguration
  mailDelivery: MailDeliveryPort
} {
  return {
    emailGenerator: {
      baseUrl: "http://mail-development.invalid",
      footer: { homepageText: "Authworks", homepageUrl: publicOrigin, hompageSubtitle: "Secure identity" },
      fetch: async (input, init) => {
        const path = new URL(String(input)).pathname.split("/").at(-1) ?? "email"
        const body = typeof init?.body === "string" ? init.body : "{}"
        const message = { subject: `Authworks ${path}`, text: body, html: body }
        return Response.json(message)
      },
    },
    mailDelivery: {
      deliver: async ({ message, to }) => {
        console.info("mail delivery disabled (dev)", { recipient: to, subject: message.subject, text: message.text })
        return resultCreate(undefined)
      },
    },
  }
}
