import { type DirectoryUser, type UserImportResult } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

// List all users. No sign-in is required.
export const listUsers = (): Promise<DirectoryUser[]> => {
  return request<DirectoryUser[]>('/users')
}

// Import users from an Excel sheet
export const importUsers = async (rows: readonly string[][]): Promise<UserImportResult> => {
  // TODO: Import users from an Excel sheet
  return { created: 0, updated: 0 }
}

// Update a user by id
export const updateUser = async (uId: string, update: { name: string }): Promise<void> => {
  // TODO: Update a user by id
  return
}

// Delete a user by id
export const deleteUser = async (uId: string): Promise<void> => {
  // TODO: Delete a user by id
  return
}
