import type { UserAttributes, UserStallAttributes } from '@server/db/userModel'
import { useQuery } from '@tanstack/react-query'
import type { UseQueryOptions } from '@tanstack/react-query'
import type { UserWithRole } from 'better-auth/client/plugins'

import { api } from '@/lib/api'
import type { authClient } from '@/lib/auth-client'

export type AuthSession = typeof authClient.$Infer.Session | null

export type GetUsersResponse = {
  users: (UserWithRole & Partial<Pick<UserAttributes, 'phone'>>)[]
}

export type GetRentalsResponse = {
  user: UserStallAttributes[]
}

export type SendReminderEmailResponse = {
  to: string
  subject: string
  text: string
}

export async function fetchUsers(): Promise<GetUsersResponse> {
  const res = await fetch('/api/auth/admin/list-users?sortBy=name', {
    credentials: 'include',
  })

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      message?: string
    } | null
    throw new Error(body?.message || res.statusText)
  }

  const data = (await res.json()) as {
    users?: GetUsersResponse['users']
  } | null
  if (!data?.users) throw new Error('Failed to fetch users')

  return { users: data.users }
}

export async function fetchRentals(): Promise<GetRentalsResponse> {
  const res = await api.users['rentals'].$get()

  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error)
  }

  const data = await res.json()
  const { user } = data

  if (!Array.isArray(user)) throw new Error('Invalid user data format')

  return { user }
}

export const useSession = () => {
  return useQuery<AuthSession>({
    queryKey: ['user-session'],
    queryFn: async () => {
      const res = await fetch('/api/auth/get-session', {
        credentials: 'include',
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          message?: string
        } | null
        throw new Error(body?.message || res.statusText)
      }
      return (await res.json()) as AuthSession
    },
    staleTime: 1000 * 60 * 5,
    retry: 1,
  })
}

export async function sendReminderEmail({
  to,
  subject,
  text,
}: SendReminderEmailResponse) {
  const res = await api.users['send-reminder-email'].$post({
    json: { to, subject, text },
  })

  if (!res.ok) {
    const data = await res.json()
    throw new Error('message' in data ? data.message : data.error)
  }

  const data = await res.json()
  return data
}

// query key
export const usersQueryKey = {
  all: ['user'],
  users: () => [...usersQueryKey.all, 'get-user'],
  rentals: () => [...usersQueryKey.all, 'get-rental'],
}

// QueryOptions
export const fetchUsersQueryOptions: UseQueryOptions<GetUsersResponse> = {
  queryKey: usersQueryKey.users(),
  queryFn: fetchUsers,
  staleTime: 1000 * 60 * 1, // 1 minute
}

export const fetchRentalsQueryOptions: UseQueryOptions<GetRentalsResponse> = {
  queryKey: usersQueryKey.rentals(),
  queryFn: fetchRentals,
  staleTime: 1000 * 60 * 1, // 1 minute
}
