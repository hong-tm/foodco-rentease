import { pgPool } from '../db/pgPool.js'
import type {
  Feedback,
  Notification,
  Stall,
  StallTierAttributes,
  user,
} from '../db/userModel.js'
import { canReadStallOwnersSync } from './stallAccess.js'
import type { SessionUser } from './verifyuser.js'

type StallOwnerPayload = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  createdAt: Date
  updatedAt: Date
  role: string | null
  banned: boolean | null
  banReason: string | null
  banExpires: Date | null
  phone: string | null
}

function mapOwner(row: Record<string, any>): StallOwnerPayload | null {
  if (!row.u_id) return null
  return {
    id: row.u_id,
    name: row.u_name,
    email: row.u_email,
    emailVerified: row.u_emailVerified,
    image: row.u_image,
    createdAt: row.u_createdAt,
    updatedAt: row.u_updatedAt,
    role: row.u_role,
    banned: row.u_banned,
    banReason: row.u_banReason,
    banExpires: row.u_banExpires,
    phone: row.u_phone,
  }
}

function mapTier(row: Record<string, any>) {
  if (row.t_tierId === null || row.t_tierId === undefined) return null
  return {
    tierId: row.t_tierId,
    tierName: row.t_tierName,
    tierPrice: row.t_tierPrice,
    createdAt: row.t_createdAt,
    updatedAt: row.t_updatedAt,
  }
}

const STALLS_ADMIN_QUERY = {
  name: 'fc_stalls_admin',
  text: `
    SELECT
      s."stallNumber", s."stallName", s."description", s."stallImage",
      s."stallSize", s."stallTierNo", s."stallOwner", s."rentStatus",
      s."startAt", s."endAt", s."createdAt", s."updatedAt",
      t."tierId" AS "t_tierId", t."tierName" AS "t_tierName",
      t."tierPrice" AS "t_tierPrice", t."createdAt" AS "t_createdAt",
      t."updatedAt" AS "t_updatedAt",
      u."id" AS "u_id", u."name" AS "u_name", u."email" AS "u_email",
      u."emailVerified" AS "u_emailVerified", u."image" AS "u_image",
      u."createdAt" AS "u_createdAt", u."updatedAt" AS "u_updatedAt",
      u."role" AS "u_role", u."banned" AS "u_banned",
      u."banReason" AS "u_banReason", u."banExpires" AS "u_banExpires",
      u."phone" AS "u_phone"
    FROM "Stalls" s
    LEFT JOIN "StallTiers" t ON s."stallTierNo" = t."tierId"
    LEFT JOIN "user" u ON s."stallOwner" = u."id"
    ORDER BY s."stallNumber" ASC
  `,
}

const STALLS_VIEWER_SQL = `
  SELECT
    s."stallNumber", s."stallName", s."description", s."stallImage",
    s."stallSize", s."stallTierNo", s."stallOwner", s."rentStatus",
    s."startAt", s."endAt", s."createdAt", s."updatedAt",
    t."tierId" AS "t_tierId", t."tierName" AS "t_tierName",
    t."tierPrice" AS "t_tierPrice", t."createdAt" AS "t_createdAt",
    t."updatedAt" AS "t_updatedAt",
    u."id" AS "u_id", u."name" AS "u_name", u."email" AS "u_email",
    u."emailVerified" AS "u_emailVerified", u."image" AS "u_image",
    u."createdAt" AS "u_createdAt", u."updatedAt" AS "u_updatedAt",
    u."role" AS "u_role", u."banned" AS "u_banned",
    u."banReason" AS "u_banReason", u."banExpires" AS "u_banExpires",
    u."phone" AS "u_phone"
  FROM "Stalls" s
  LEFT JOIN "StallTiers" t ON s."stallTierNo" = t."tierId"
  LEFT JOIN "user" u ON s."stallOwner" = u."id" AND s."stallOwner" = $1
  ORDER BY s."stallNumber" ASC
`

export async function queryStallsForViewer(
  viewer: SessionUser,
): Promise<Stall[]> {
  const canReadAll = canReadStallOwnersSync(viewer)
  const { rows } = canReadAll
    ? await pgPool.query(STALLS_ADMIN_QUERY)
    : await pgPool.query({
        name: 'fc_stalls_viewer',
        text: STALLS_VIEWER_SQL,
        values: [viewer.id],
      })

  return rows.map((row) => {
    const base: Record<string, any> = {
      stallNumber: row.stallNumber,
      stallName: row.stallName,
      description: row.description,
      stallImage: row.stallImage,
      stallSize: row.stallSize,
      stallTierNo: row.stallTierNo,
      rentStatus: row.rentStatus,
      startAt: row.startAt,
      endAt: row.endAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      stallTierNumber: mapTier(row),
    }
    if (canReadAll || row.stallOwner === viewer.id) {
      base.stallOwner = row.stallOwner
      base.stallOwnerId = mapOwner(row)
    }
    return base
  }) as unknown as Stall[]
}

export async function queryStallNumbers(): Promise<number[]> {
  const { rows } = await pgPool.query({
    name: 'fc_stall_numbers',
    text: 'SELECT "stallNumber" FROM "Stalls" ORDER BY "stallNumber" ASC',
  })
  return rows.map((r) => r.stallNumber)
}

export async function queryStallTierPrices(): Promise<StallTierAttributes[]> {
  const { rows } = await pgPool.query({
    name: 'fc_stall_tiers',
    text: 'SELECT "tierId", "tierName", "tierPrice", "createdAt", "updatedAt" FROM "StallTiers" ORDER BY "tierId" ASC',
  })
  return rows as unknown as StallTierAttributes[]
}

const STALLS_BY_OWNER_SQL = `
  SELECT
    u."id" AS "u_id", u."name" AS "u_name", u."email" AS "u_email",
    u."emailVerified" AS "u_emailVerified", u."image" AS "u_image",
    u."createdAt" AS "u_createdAt", u."updatedAt" AS "u_updatedAt",
    u."role" AS "u_role", u."banned" AS "u_banned",
    u."banReason" AS "u_banReason", u."banExpires" AS "u_banExpires",
    u."phone" AS "u_phone",
    s."stallNumber", s."stallName", s."description", s."stallImage",
    s."stallSize", s."stallTierNo", s."stallOwner", s."rentStatus",
    s."startAt", s."endAt", s."createdAt" AS "s_createdAt", s."updatedAt" AS "s_updatedAt",
    t."tierId" AS "t_tierId", t."tierName" AS "t_tierName",
    t."tierPrice" AS "t_tierPrice", t."createdAt" AS "t_createdAt",
    t."updatedAt" AS "t_updatedAt"
  FROM "user" u
  LEFT JOIN "Stalls" s ON s."stallOwner" = u."id"
  LEFT JOIN "StallTiers" t ON s."stallTierNo" = t."tierId"
  WHERE u."id" = $1
  ORDER BY s."stallNumber" ASC
`

export async function queryStallsByOwner(
  stallOwner: string,
): Promise<{ stalls: Stall[]; user: user } | null> {
  const { rows } = await pgPool.query({
    name: 'fc_stalls_by_owner',
    text: STALLS_BY_OWNER_SQL,
    values: [stallOwner],
  })

  if (rows.length === 0) return null

  const owner = mapOwner(rows[0])!
  const stalls = rows
    .filter((row) => row.stallNumber !== null && row.stallNumber !== undefined)
    .map((row) => ({
      stallNumber: row.stallNumber,
      stallName: row.stallName,
      description: row.description,
      stallImage: row.stallImage,
      stallSize: row.stallSize,
      stallTierNo: row.stallTierNo,
      stallOwner: row.stallOwner,
      rentStatus: row.rentStatus,
      startAt: row.startAt,
      endAt: row.endAt,
      createdAt: row.s_createdAt,
      updatedAt: row.s_updatedAt,
      stallTierNumber: mapTier(row),
      user: owner,
    }))

  return {
    stalls: stalls as unknown as Stall[],
    user: owner as unknown as user,
  }
}

const PAYMENTS_BASE_SQL = `
  SELECT
    p."paymentId", p."paymentType", p."paymentAmount", p."paymentStatus",
    p."paymentDate", p."stallId", p."userId", p."createdAt", p."updatedAt",
    u."id" AS "u_id", u."name" AS "u_name", u."email" AS "u_email",
    u."emailVerified" AS "u_emailVerified", u."image" AS "u_image",
    u."createdAt" AS "u_createdAt", u."updatedAt" AS "u_updatedAt",
    u."role" AS "u_role", u."banned" AS "u_banned",
    u."banReason" AS "u_banReason", u."banExpires" AS "u_banExpires",
    u."phone" AS "u_phone"
  FROM "Payments" p
  LEFT JOIN "user" u ON p."userId" = u."id"
`

export async function queryPayments(userId?: string) {
  const { rows } = userId
    ? await pgPool.query({
        name: 'fc_payments_user',
        text: `${PAYMENTS_BASE_SQL} WHERE p."userId" = $1 ORDER BY p."paymentDate" DESC`,
        values: [userId],
      })
    : await pgPool.query({
        name: 'fc_payments_all',
        text: `${PAYMENTS_BASE_SQL} ORDER BY p."paymentDate" DESC`,
      })

  return rows.map((row) => ({
    paymentId: row.paymentId,
    paymentType: row.paymentType,
    paymentAmount: row.paymentAmount,
    paymentStatus: row.paymentStatus,
    paymentDate: row.paymentDate,
    stallId: row.stallId,
    userId: row.userId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    paymentUser: mapOwner(row),
  }))
}

export async function queryFeedbacks(): Promise<Feedback[]> {
  const { rows } = await pgPool.query({
    name: 'fc_feedbacks_all',
    text: `
      SELECT "id", "feedbackContent", "happiness", "stall", "createdAt", "updatedAt"
      FROM "Feedbacks"
      ORDER BY "createdAt" DESC
    `,
  })
  return rows as unknown as Feedback[]
}

export async function queryNotificationsAdmin(): Promise<Notification[]> {
  const { rows } = await pgPool.query({
    name: 'fc_notifications_admin',
    text: `
      SELECT "notificationId", "userId", "notificationMessage", "notificationRead",
             "appointmentDate", "stallNumber", "createdAt", "updatedAt"
      FROM "Notifications"
      ORDER BY
        CASE
          WHEN "notificationRead" IS NULL THEN 1
          WHEN "notificationRead" = true THEN 2
          ELSE 3
        END ASC,
        "appointmentDate" ASC
    `,
  })
  return rows as unknown as Notification[]
}

export async function queryNotificationsByUser(
  userId: string,
): Promise<Notification[]> {
  const { rows } = await pgPool.query({
    name: 'fc_notifications_user',
    text: `
      SELECT "notificationId", "userId", "notificationMessage", "notificationRead",
             "appointmentDate", "stallNumber", "createdAt", "updatedAt"
      FROM "Notifications"
      WHERE "userId" = $1
      ORDER BY
        CASE
          WHEN "notificationRead" = true THEN 1
          WHEN "notificationRead" IS NULL THEN 2
          ELSE 3
        END ASC,
        "appointmentDate" ASC
    `,
    values: [userId],
  })
  return rows as unknown as Notification[]
}

export async function queryRentalUsers(): Promise<user[]> {
  const { rows } = await pgPool.query({
    name: 'fc_rental_users',
    text: `
      SELECT
        u."id" AS "u_id", u."name" AS "u_name", u."email" AS "u_email",
        u."emailVerified" AS "u_emailVerified", u."image" AS "u_image",
        u."createdAt" AS "u_createdAt", u."updatedAt" AS "u_updatedAt",
        u."role" AS "u_role", u."banned" AS "u_banned",
        u."banReason" AS "u_banReason", u."banExpires" AS "u_banExpires",
        u."phone" AS "u_phone",
        s."stallNumber", s."stallName", s."description", s."stallImage",
        s."stallSize", s."stallTierNo", s."stallOwner", s."rentStatus",
        s."startAt", s."endAt", s."createdAt" AS "s_createdAt", s."updatedAt" AS "s_updatedAt"
      FROM "user" u
      LEFT JOIN "Stalls" s ON s."stallOwner" = u."id"
      WHERE u."role" <> 'user'
      ORDER BY s."endAt" ASC
    `,
  })

  const usersMap = new Map<
    string,
    StallOwnerPayload & { stalls: Record<string, any>[] }
  >()
  for (const row of rows) {
    let entry = usersMap.get(row.u_id)
    if (!entry) {
      entry = { ...mapOwner(row)!, stalls: [] }
      usersMap.set(row.u_id, entry)
    }
    if (row.stallNumber !== null && row.stallNumber !== undefined) {
      entry.stalls.push({
        stallNumber: row.stallNumber,
        stallName: row.stallName,
        description: row.description,
        stallImage: row.stallImage,
        stallSize: row.stallSize,
        stallTierNo: row.stallTierNo,
        stallOwner: row.stallOwner,
        rentStatus: row.rentStatus,
        startAt: row.startAt,
        endAt: row.endAt,
        createdAt: row.s_createdAt,
        updatedAt: row.s_updatedAt,
      })
    }
  }
  return [...usersMap.values()] as unknown as user[]
}

export async function queryAdminUsersList() {
  const { rows } = await pgPool.query({
    name: 'fc_admin_users_list',
    text: `
      SELECT
        "id", "name", "email", "emailVerified", "image",
        "createdAt", "updatedAt", "role", "banned",
        "banReason", "banExpires", "phone"
      FROM "user"
      ORDER BY "name" ASC
      LIMIT 100
    `,
  })
  return rows
}
