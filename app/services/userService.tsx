import { type DayCounts, type ManagedUser, type UserData, type UserImportResult, type UserUpdate } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

function authHeaders(user: UserData): HeadersInit {
  return {
    'x-user-id': user.uId,
    'x-authentication-id': user.authenticationId,
  }
}

export function myDayCounts(user: UserData): Promise<DayCounts> {
  return request<DayCounts>('/users/me', { headers: authHeaders(user) })
}

export function listUsers(user: UserData): Promise<ManagedUser[]> {
  return request<ManagedUser[]>('/users', { headers: authHeaders(user) })
}

export function updateUser(user: UserData, uId: string, update: UserUpdate): Promise<void> {
  return request<void>(`/users/${encodeURIComponent(uId)}`, {
    method: 'PUT',
    headers: authHeaders(user),
    body: JSON.stringify(update),
  })
}

export function importUsers(user: UserData, rows: unknown[][]): Promise<UserImportResult> {
  return request<UserImportResult>('/users/import', {
    method: 'POST',
    headers: authHeaders(user),
    body: JSON.stringify({ rows }),
  })
}

export function deleteUser(user: UserData, uId: string): Promise<void> {
  return request<void>(`/users/${encodeURIComponent(uId)}`, {
    method: 'DELETE',
    headers: authHeaders(user),
  })
}

// Logout the user
export function logoutUser(uId: string, mId: string) {
  void request<void>('/users/logout', {
    method: 'POST',
    body: JSON.stringify({ uId, mId }),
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
