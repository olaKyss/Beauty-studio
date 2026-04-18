import type {
  AppointmentDraft,
  AppointmentEquipmentItem,
  AppointmentViewModel,
  ClientQuickView,
  TagViewModel,
  DayWorkWindow,
} from './types'
import { formatApiError } from '../../utils/apiError'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5180'
let authTokenGetter: (() => string | null) | null = null
let unauthorizedHandler: (() => void) | null = null

export function configureApiAuth(options: {
  getAccessToken: () => string | null
  onUnauthorized: () => void
}): void {
  authTokenGetter = options.getAccessToken
  unauthorizedHandler = options.onUnauthorized
}

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const accessToken = authTokenGetter?.() ?? null
  const body = init?.body
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    })
  } catch {
    throw new Error(`Не вдалося зʼєднатися з API (${API_BASE_URL}). Перевірте, чи запущено BeautyStudioApi.`)
  }

  if (response.status === 401) {
    unauthorizedHandler?.()
  }

  if (!response.ok) {
    const message = await response.text()
    throw new Error(formatApiError(message || 'Request failed'))
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export function getAppointmentsByDate(date: string): Promise<AppointmentViewModel[]> {
  return requestJson<AppointmentViewModel[]>(`/api/admin/appointments?date=${encodeURIComponent(date)}`)
}

export function getSchedulesByDate(date: string): Promise<DayWorkWindow[]> {
  return requestJson<DayWorkWindow[]>(`/api/admin/schedules?date=${encodeURIComponent(date)}`)
}

export function upsertScheduleWindow(payload: {
  employeeId: number
  workDate: string
  startTime: string
  endTime: string
  breakStartTime?: string | null
  breakEndTime?: string | null
}): Promise<void> {
  return requestJson<void>('/api/admin/schedules/window', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function createAppointment(payload: AppointmentDraft): Promise<AppointmentViewModel> {
  return requestJson<AppointmentViewModel>('/api/admin/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateAppointment(id: number, payload: AppointmentDraft): Promise<AppointmentViewModel> {
  return requestJson<AppointmentViewModel>(`/api/admin/appointments/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function updateAppointmentStatus(id: number, statusId: number): Promise<void> {
  return requestJson<void>(`/api/admin/appointments/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ statusId }),
  })
}

export function getClientQuickView(id: number): Promise<ClientQuickView> {
  return requestJson<ClientQuickView>(`/api/admin/clients/${id}`)
}

export function getTagsLookup(): Promise<TagViewModel[]> {
  return requestJson<TagViewModel[]>('/api/admin/lookups/tags')
}

export function getEquipmentLookup(): Promise<Array<Pick<AppointmentEquipmentItem, 'equipmentId' | 'equipmentName'>>> {
  return requestJson<Array<{ id: number; name: string }>>('/api/admin/lookups/equipment').then((items) =>
    items.map((item) => ({ equipmentId: item.id, equipmentName: item.name })),
  )
}

export function getEmployeeTypesLookup(): Promise<Array<{ id: number; name: string }>> {
  return requestJson<Array<{ id: number; name: string }>>('/api/admin/lookups/employee-types')
}

export interface AppointmentServiceLookup {
  id: number
  name: string
  durationMinutes: number
  priceFrom: number
}

export function getAppointmentServicesLookup(q?: string): Promise<AppointmentServiceLookup[]> {
  const query = q ? `?q=${encodeURIComponent(q)}` : ''
  return requestJson<AppointmentServiceLookup[]>(`/api/admin/lookups/appointment-services${query}`)
}

export interface BookableEmployeeLookup {
  id: number
  firstName: string
  lastName: string
  photoUrl: string | null
}

export function getBookableEmployeesLookup(): Promise<BookableEmployeeLookup[]> {
  return requestJson<BookableEmployeeLookup[]>('/api/admin/lookups/bookable-employees')
}
