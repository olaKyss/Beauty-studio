import { requestJson } from '../admin-day-schedule/api'

export interface ServiceCategoryLookupItem {
  id: number
  name: string
  description?: string | null
}

export interface ServiceListItem {
  id: number
  name: string
  serviceCategoryId: number
  categoryName: string
  durationMinutes: number
  priceFrom: number
  priceTo: number
}

export interface CreateOrUpdateServicePayload {
  name: string
  serviceCategoryId: number
  durationMinutes: number
  priceFrom: number
  priceTo: number
}

export interface CreateServiceCategoryPayload {
  name: string
  description?: string | null
}

export function getServiceCategories(): Promise<ServiceCategoryLookupItem[]> {
  return requestJson<ServiceCategoryLookupItem[]>('/api/admin/lookups/service-categories')
}

export function listServices(q?: string): Promise<ServiceListItem[]> {
  const query = q ? `?q=${encodeURIComponent(q)}` : ''
  return requestJson<ServiceListItem[]>(`/api/admin/services${query}`)
}

export function createService(payload: CreateOrUpdateServicePayload): Promise<{ id: number }> {
  return requestJson<{ id: number }>('/api/admin/services', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateService(id: number, payload: CreateOrUpdateServicePayload): Promise<void> {
  return requestJson<void>(`/api/admin/services/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteService(id: number): Promise<void> {
  return requestJson<void>(`/api/admin/services/${id}`, {
    method: 'DELETE',
  })
}

export function createServiceCategory(payload: CreateServiceCategoryPayload): Promise<{ id: number }> {
  return requestJson<{ id: number }>('/api/admin/service-categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateServiceCategory(id: number, payload: CreateServiceCategoryPayload): Promise<void> {
  return requestJson<void>(`/api/admin/service-categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteServiceCategory(id: number): Promise<void> {
  return requestJson<void>(`/api/admin/service-categories/${id}`, {
    method: 'DELETE',
  })
}

