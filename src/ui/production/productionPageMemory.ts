import { productionPageMemoryStoreCreate } from "./productionPageMemoryStoreCreate.js"

export const productionPageMemory = productionPageMemoryStoreCreate({ maxEntries: 50 })
