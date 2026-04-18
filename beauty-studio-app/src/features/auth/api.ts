import { formatApiError } from '../../utils/apiError'
import type { AuthSession } from './types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5180'

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    })
  } catch {
    throw new Error(`Не вдалося зʼєднатися з API (${API_BASE_URL}). Перевірте, чи запущено BeautyStudioApi.`)
  }

  if (!response.ok) {
    const message = await response.text()
    throw new Error(formatApiError(message || 'Request failed'))
  }

  return (await response.json()) as T
}

interface RegisterOwnerPayload {
  firstName: string
  lastName: string
  email: string
  password: string
  salonName: string
}

interface LoginResponse {
  accessToken: string
  userId: number
  role: string
  firstName: string
  lastName: string
  salonId: number
  employeeId: number | null
  staffKind: string | null
}

export function registerOwner(payload: RegisterOwnerPayload): Promise<{ ownerId: number; salonId: number }> {
  return requestJson('/api/auth/register-owner', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function loginOwner(email: string, password: string): Promise<AuthSession> {
  const result = await requestJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })

  return {
    accessToken: result.accessToken,
    user: {
      userId: result.userId,
      firstName: result.firstName,
      lastName: result.lastName,
      role: result.role,
      salonId: result.salonId,
      employeeId: result.employeeId,
      staffKind: result.staffKind,
    },
  }
}
