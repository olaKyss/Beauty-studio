import type { AuthSession } from './types'

const AUTH_STORAGE_KEY = 'beautyStudio.authSession'

export function saveAuthSession(session: AuthSession): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
}

export function loadAuthSession(): AuthSession | null {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY)
  if (!raw) {
    return null
  }

  try {
    const parsed = JSON.parse(raw) as AuthSession
    if (parsed.user) {
      if (parsed.user.employeeId === undefined) {
        parsed.user.employeeId = null
      }
      if (parsed.user.staffKind === undefined) {
        parsed.user.staffKind = null
      }
    }
    return parsed
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    return null
  }
}

export function clearAuthSession(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY)
}
