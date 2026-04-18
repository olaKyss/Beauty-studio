import { formatApiError } from '../../utils/apiError'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5180'

function messageForHttpStatus(status: number): string {
  switch (status) {
    case 404:
      return 'Салон не знайдено. Перевірте ідентифікатор у посиланні (/book/…) або зверніться до адміністратора.'
    case 400:
      return 'Некоректний запит.'
    case 401:
    case 403:
      return 'Доступ заборонено.'
    case 429:
      return 'Забагато запитів. Спробуйте пізніше.'
    default:
      if (status >= 500) {
        return 'Помилка сервера. Спробуйте пізніше.'
      }
      return `Помилка запиту (${status})`
  }
}

async function parseErrorResponse(response: Response): Promise<string> {
  const message = (await response.text()).trim()
  if (message.length > 0) {
    return formatApiError(message)
  }
  return formatApiError(messageForHttpStatus(response.status))
}

export async function publicGetJson<T>(path: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
  } catch {
    throw new Error(`Не вдалося зʼєднатися з API (${API_BASE_URL}). Перевірте, чи запущено BeautyStudioApi.`)
  }

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }

  return (await response.json()) as T
}

export async function publicPostJson<T>(path: string, body: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error(`Не вдалося зʼєднатися з API (${API_BASE_URL}). Перевірте, чи запущено BeautyStudioApi.`)
  }

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response))
  }

  const text = await response.text()
  const trimmed = text.trim()
  if (!trimmed) {
    return undefined as T
  }

  try {
    return JSON.parse(trimmed) as T
  } catch {
    throw new Error('Некоректна відповідь сервера.')
  }
}

export function getBookingMeta(salonId: number) {
  return publicGetJson<{ name: string }>(`/api/public/booking/${salonId}/meta`)
}

export function getAvailableDates(salonId: number, from: string, to: string) {
  const q = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  return publicGetJson<string[]>(`/api/public/booking/${salonId}/available-dates?${q}`)
}

export function getEmployeesForDate(salonId: number, date: string) {
  return publicGetJson<PublicEmployee[]>(
    `/api/public/booking/${salonId}/employees?date=${encodeURIComponent(date)}`,
  )
}

export function getServiceCategories(salonId: number) {
  return publicGetJson<PublicServiceCategory[]>(`/api/public/booking/${salonId}/service-categories`)
}

export function getServices(salonId: number, q?: string) {
  const suffix = q ? `?q=${encodeURIComponent(q)}` : ''
  return publicGetJson<PublicService[]>(`/api/public/booking/${salonId}/services${suffix}`)
}

export function getTimeSlots(salonId: number, date: string, employeeId: number, serviceId: number) {
  const q = new URLSearchParams({
    date,
    employeeId: String(employeeId),
    serviceId: String(serviceId),
  })
  return publicGetJson<PublicTimeSlot[]>(`/api/public/booking/${salonId}/time-slots?${q.toString()}`)
}

export function createPublicAppointment(
  salonId: number,
  payload: PublicCreateAppointmentPayload,
): Promise<PublicCreateAppointmentResult> {
  return publicPostJson<PublicCreateAppointmentResult>(
    `/api/public/booking/${salonId}/appointments`,
    payload,
  )
}

export interface PublicEmployee {
  id: number
  name: string
  photoUrl: string | null
  jobTitle: string
}

export interface PublicServiceCategory {
  id: number
  name: string
}

export interface PublicService {
  id: number
  name: string
  serviceCategoryId: number
  categoryName: string
  durationMinutes: number
  priceFrom: number
}

export interface PublicTimeSlot {
  startDate: string
  endDate: string
}

export interface PublicCreateAppointmentPayload {
  firstName: string
  lastName: string
  phone: string
  employeeId: number
  serviceId: number
  startDate: string
  endDate: string
}

export interface PublicCreateAppointmentResult {
  appointmentId: number
}
