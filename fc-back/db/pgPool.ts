import { Pool } from 'pg'

import { pgConfig } from './pgConfig.js'

export const pgPool = new Pool({
  ...pgConfig,
  max: 20,
})

export async function ensureIndexes() {
  const statements = [
    'CREATE INDEX IF NOT EXISTS idx_payments_user_date ON "Payments" ("userId", "paymentDate" DESC)',
    'CREATE INDEX IF NOT EXISTS idx_payments_date ON "Payments" ("paymentDate" DESC)',
    'CREATE INDEX IF NOT EXISTS idx_notifications_user ON "Notifications" ("userId")',
    'CREATE INDEX IF NOT EXISTS idx_stalls_owner ON "Stalls" ("stallOwner")',
    'CREATE INDEX IF NOT EXISTS idx_feedbacks_created ON "Feedbacks" ("createdAt" DESC)',
    'CREATE INDEX IF NOT EXISTS idx_feedbacks_stall ON "Feedbacks" ("stall")',
  ]
  await Promise.all(statements.map((sql) => pgPool.query(sql)))
}
