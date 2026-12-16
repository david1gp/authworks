import { loginFrameStateCreate } from "./loginFrameStateCreate.js"

export function loginUnavailableFrameStateCreate() {
  return loginFrameStateCreate(() => ({
    branding: {
      dark: {
        backgroundColor: "#191919",
        fontColor: "#d4d4d4",
        primaryColor: "#529de9",
        warnColor: "#f06a6a",
      },
      disableWatermark: true,
      light: {
        backgroundColor: "#ffffff",
        fontColor: "#37352f",
        primaryColor: "#2383e2",
        warnColor: "#e03e3e",
      },
      themeMode: "system" as const,
    },
  }))
}
