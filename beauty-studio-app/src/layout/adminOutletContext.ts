import type { AuthSession } from '../features/auth/types'

export interface AdminOutletContext {
  session: AuthSession
  onLogout: () => void
  userDisplayName: string
}
