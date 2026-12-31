import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

export const sessionGeoCacheTable = sqliteTable("session_geo_cache", {
  countryCode: text("country_code"),
  ip: text("ip").primaryKey(),
  region: text("region"),
  updatedAt: integer("updated_at").notNull(),
})

export type SessionGeoCacheRow = typeof sessionGeoCacheTable.$inferSelect
