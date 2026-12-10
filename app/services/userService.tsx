import { type DirectoryUser, type StatusImportResult, type UserDirectory, type UserImportResult, type UserUpdate } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

export type UserDraft = UserUpdate

// List all users. No sign-in is required.
export const listUsers = (): Promise<UserDirectory> => {
  return request<UserDirectory>('/users')
}

// Import users from import_users. A v marks a job the person holds.
export const importUsers = (rows: readonly (readonly unknown[])[]): Promise<UserImportResult> => {
  return request<UserImportResult>('/users/import', { method: 'POST', body: JSON.stringify({ rows }) })
}

// Import דוח 1: statuses from an Excel sheet
export const importStatuses = (rows: readonly (readonly unknown[])[]): Promise<StatusImportResult> => {
  return request<StatusImportResult>('/users/statuses', { method: 'POST', body: JSON.stringify({ rows }) })
}

// Create a user
export const createUser = (draft: UserDraft): Promise<DirectoryUser> => {
  return request<DirectoryUser>('/users', { method: 'POST', body: JSON.stringify(draft) })
}

// Update a user by name
export const updateUser = (name: string, update: UserUpdate): Promise<DirectoryUser> => {
  return request<DirectoryUser>(`/users/${encodeURIComponent(name)}`, { method: 'PUT', body: JSON.stringify(update) })
}

// Delete a user by name
export const deleteUser = (name: string): Promise<void> => {
  return request<void>(`/users/${encodeURIComponent(name)}`, { method: 'DELETE' })
}
