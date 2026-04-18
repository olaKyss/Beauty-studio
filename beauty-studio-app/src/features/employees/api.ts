import { requestJson } from '../admin-day-schedule/api'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5180'

export function employeePhotoUrl(photoPath: string | null | undefined): string | null {
  if (!photoPath) {
    return null
  }
  if (photoPath.startsWith('http')) {
    return photoPath
  }
  return `${API_BASE_URL}${photoPath}`
}

export interface EmployeeListItem {
  id: number
  firstName: string
  lastName: string
  phone: string | null
  workEmail: string | null
  loginEmail: string | null
  staffKind: string
  isBookable: boolean
  photoUrl: string | null
  jobTitle: string
  userId: number | null
}

export interface CreateEmployeePayload {
  firstName: string
  lastName: string
  phone?: string | null
  workEmail?: string | null
  jobTitle: string
  staffKind: 'SalonAdmin' | 'Master'
  isBookable: boolean
  createLogin?: boolean
  email?: string | null
  password?: string | null
}

export interface UpdateEmployeePayload {
  firstName: string
  lastName: string
  phone?: string | null
  workEmail?: string | null
  jobTitle: string
  staffKind: 'SalonAdmin' | 'Master'
  isBookable: boolean
}

export function getEmployees(q?: string): Promise<EmployeeListItem[]> {
  const query = q ? `?q=${encodeURIComponent(q)}` : ''
  return requestJson<EmployeeListItem[]>(`/api/admin/employees${query}`)
}

export function createEmployee(payload: CreateEmployeePayload): Promise<{ id: number }> {
  return requestJson<{ id: number }>('/api/admin/employees', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateEmployee(id: number, payload: UpdateEmployeePayload): Promise<void> {
  return requestJson<void>(`/api/admin/employees/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteEmployee(id: number): Promise<void> {
  return requestJson<void>(`/api/admin/employees/${id}`, {
    method: 'DELETE',
  })
}

export function uploadEmployeePhoto(id: number, file: File): Promise<{ photoUrl: string }> {
  const formData = new FormData()
  formData.append('file', file)
  return requestJson<{ photoUrl: string }>(`/api/admin/employees/${id}/photo`, {
    method: 'POST',
    body: formData,
  })
}
