import { requestJson } from '../admin-day-schedule/api'
import type { ClientQuickView } from '../admin-day-schedule/types'

export interface ClientLookupItem {
  id: number
  firstName: string
  lastName: string
}

export interface ClientListItem {
  id: number
  firstName: string
  lastName: string
  phone: string | null
  birthDate: string | null
  lastAppointmentStartDate: string | null
  lastAppointmentServiceName: string | null
}

export interface CreateClientPayload {
  firstName: string
  lastName: string
  phone: string
  birthDate?: string | null
  note?: string | null
}

export interface UpdateClientPayload {
  firstName: string
  lastName: string
  phone: string
  birthDate?: string | null
  note?: string | null
}

export function lookupClientByPhone(phone: string): Promise<ClientLookupItem> {
  return requestJson<ClientLookupItem>(`/api/admin/clients/lookup?phone=${encodeURIComponent(phone)}`)
}

export function listClients(q?: string): Promise<ClientListItem[]> {
  const query = q ? `?q=${encodeURIComponent(q)}` : ''
  return requestJson<ClientListItem[]>(`/api/admin/clients${query}`)
}

export function getClientQuickView(id: number): Promise<ClientQuickView> {
  return requestJson<ClientQuickView>(`/api/admin/clients/${id}`)
}

export function createClient(payload: CreateClientPayload): Promise<{ id: number }> {
  return requestJson<{ id: number }>('/api/admin/clients', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateClient(id: number, payload: UpdateClientPayload): Promise<{ id: number }> {
  return requestJson<{ id: number }>(`/api/admin/clients/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

