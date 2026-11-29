import type { ApiErrorBody } from '@shared/systemTypes.tsx'

// Execute a request to the API
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // Execute the request
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  // Handle error
  if (!response.ok) {
    let message = 'הבקשה נכשלה'
    try {
      const body = (await response.json()) as ApiErrorBody
      if (body.message) message = body.message
    } catch {
      // The response had no JSON body.
    }
    throw new Error(message)
  }

  // Return the response if it is not 204
  if (response.status === 204) return undefined as T
  
  // Return the response as JSON
  return (await response.json()) as T
}
