import type {
  AppointmentDraft,
  AppointmentViewModel,
  ClientQuickView,
  DayWorkWindow,
} from './types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000'

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  })

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || 'Request failed')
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
