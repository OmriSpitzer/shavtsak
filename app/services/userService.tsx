import { type UserData, type UserType } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

function authHeaders(user: UserData): HeadersInit {
  return {
    uId: user.uId,
    authenticationId: user.authenticationId,
  }
}

export function listUsers(user: UserData): Promise<UserData[]> {
  return request<UserData[]>('/users', { headers: authHeaders(user) })
}

export function updateUser(user: UserData, uId: string, update: { name: string, type: UserType }): Promise<void> {
  return request<void>(`/users/${encodeURIComponent(uId)}`, {
    method: 'PUT',
    headers: authHeaders(user),
    body: JSON.stringify(update),
  })
}

export function deleteUser(user: UserData, uId: string): Promise<void> {
  return request<void>(`/users/${encodeURIComponent(uId)}`, {
    method: 'DELETE',
    headers: authHeaders(user),
  })
}

// Logout the user
export function logoutUser(authenticationId: string) {
  const authId = authenticationId.trim()
  if (!authId) return
  void request<void>(`/users/logout/${encodeURIComponent(authId)}`, {
    method: 'DELETE',
  }).catch(() => {})
}

// Login the user
export const loginUser = async (id: string): Promise<UserData | null> => {
  try {
    return await request<UserData>('/users/login', {
      method: 'POST',
      body: JSON.stringify({ id }),
    })
  } catch {
    return null
  }
}
