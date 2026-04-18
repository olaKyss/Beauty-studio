export interface AuthUser {
  userId: number
  firstName: string
  lastName: string
  role: string
  salonId: number
  employeeId: number | null
  staffKind: string | null
}

export interface AuthSession {
  accessToken: string
  user: AuthUser
}
