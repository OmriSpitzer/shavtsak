import { type UserData } from '@shared/systemTypes.tsx'
import { request } from './api.ts'

// Logout the user
export function logoutUser() {
  void request<void>('/users/logout', { method: 'POST' }).catch(() => {})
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
