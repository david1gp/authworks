import type { EmailOtpRenderRequest } from "../public/emailOtpRenderRequestSchema.js"
import { emailPreviewFooterFixture } from "./emailPreviewFooterFixture.js"

export const emailOtpPreviewFixture: EmailOtpRenderRequest = {
  delivery: {
    challengeId: "0196f2a4-7c1e-7d3a-9b1f-2e4d6c8a0b12",
    code: "123456",
    email: "member@example.test",
    expiresAt: 1_800_000_000_000,
    purpose: "sign_in",
    realmId: "realm-preview",
    userId: "user-preview",
  },
  footer: emailPreviewFooterFixture,
  url: "https://authworks.example.test/login/email-otp/code?challenge_id=0196f2a4-7c1e-7d3a-9b1f-2e4d6c8a0b12",
}
