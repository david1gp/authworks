import { whatsappOtpUsageResponseSchema } from "../../src/features/whatsappOtp/public/whatsappOtpUsageResponseSchema.js"
import type { E2eRouteFixture } from "./e2eRouteFixture.js"

export const shellWhatsappUsageFixture = {
  name: "shellWhatsappUsageFixture",
  method: "GET",
  serverRoute: "/realms/:realmId/whatsapp-otp/usage",
  body: {
    limits: { dailyPerSender: 0, hourlyPerSender: 0 },
    senders: [],
    totals: { sentLastDay: 0, sentLastHour: 0 },
    requests: { otpRequestedLastDay: 0, otpRequestedLastHour: 0 },
    attempts: {
      byStatusLastHour: { blocked: 0, failed: 0, sent: 0 },
      byStatusLastDay: { blocked: 0, failed: 0, sent: 0 },
      byPurposeLastDay: {},
    },
    recent: [],
  },
  responseSchema: whatsappOtpUsageResponseSchema,
} as const satisfies E2eRouteFixture
