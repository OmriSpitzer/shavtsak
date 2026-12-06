import { type DirectoryUser, type UserImportResult, type UserUpdate } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

export type UserDraft = UserUpdate & {
  uId: string
}

// List all users. No sign-in is required.
export const listUsers = (): Promise<DirectoryUser[]> => {
  return request<DirectoryUser[]>('/users')
}

// Import users from an Excel sheet
export const importUsers = async (rows: readonly string[][]): Promise<UserImportResult> => {
  // TODO: Import users from an Excel sheet
  return { created: 0, updated: 0 }
}

// Create a user
export const createUser = (draft: UserDraft): Promise<DirectoryUser> => {
  return request<DirectoryUser>('/users', { method: 'POST', body: JSON.stringify(draft) })
}

// Update a user by id
export const updateUser = (uId: string, update: UserUpdate): Promise<DirectoryUser> => {
  return request<DirectoryUser>(`/users/${encodeURIComponent(uId)}`, { method: 'PUT', body: JSON.stringify(update) })
}

// Delete a user by id
export const deleteUser = (uId: string): Promise<void> => {
  return request<void>(`/users/${encodeURIComponent(uId)}`, { method: 'DELETE' })
}
