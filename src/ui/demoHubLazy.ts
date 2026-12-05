import { lazy } from "solid-js"
import { recoverableChunkImport } from "./recoverableChunkImport.js"

export const demoHubLazy = lazy(
  () => recoverableChunkImport({ load: () => import("../features/demo/ui/DemoHub.js") }),
  {
    export: "DemoHub",
  },
)
