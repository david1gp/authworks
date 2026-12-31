import { mdiAlertCircle } from "@adaptive-ds/mdi/mdiAlertCircle.js"
import { mdiAlertOctagram } from "@adaptive-ds/mdi/mdiAlertOctagram.js"
import { mdiCheckCircle } from "@adaptive-ds/mdi/mdiCheckCircle.js"
import { mdiInformationOutline } from "@adaptive-ds/mdi/mdiInformationOutline.js"

export type ToastVariant = keyof typeof toastVariant

export const toastVariant = {
  filled: "filled",
  subtle: "subtle",
  default: "default",
  primary: "primary",
  success: "success",
  info: "info",
  warning: "warning",
  error: "error",
} as const

export const toastVariantIcon = {
  filled: "",
  subtle: "",
  default: "",
  primary: "",
  success: mdiCheckCircle,
  info: mdiInformationOutline,
  warning: mdiAlertCircle,
  error: mdiAlertOctagram,
} as const satisfies Record<ToastVariant, string>
