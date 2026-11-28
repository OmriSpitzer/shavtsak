import { type UserData } from '../../../shared/systemTypes.tsx'

// Login a new user
export const loginUser = async (identifier: string): Promise<UserData | null> => {
  const id = identifier.trim()

  // TODO: Implement login user
  
  const user: UserData = {
    name: 'דנה לוי',
    type: 1,
    uId: '1',
    mId: '2',
    authenticationId: 'stub-auth-1',
  }

  if (id !== user.uId && id !== user.mId) return null
  return user
}
