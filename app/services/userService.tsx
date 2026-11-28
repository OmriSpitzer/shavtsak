import { type UserData } from '../../shared/systemTypes.tsx'

// Predefined user for development
const PREDEFINED_USER: UserData = {
  name: 'דנה לוי',
  type: 1,
  uId: '1',
  mId: '2',
  authenticationId: 'auth-1',
}

// Logout the user
export function logoutUser() {
  // TODO: logout the user from the API
}

// Login the user
export const loginUser = async (id: string): Promise<UserData | null> => {
  // TODO: login the user to the API

  return PREDEFINED_USER
}
