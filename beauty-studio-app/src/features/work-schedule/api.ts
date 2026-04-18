import { requestJson } from '../admin-day-schedule/api'
import type { DayWorkWindow } from '../admin-day-schedule/types'

export { getBookableEmployeesLookup, type BookableEmployeeLookup } from '../admin-day-schedule/api'

export interface SchedulesRangeResponse {
  schedules: DayWorkWindow[]
  appointmentCounts: Array<{ employeeId: number; workDate: string; count: number }>
}

export function getSchedulesRange(from: string, to: string, employeeIds: number[]): Promise<SchedulesRangeResponse> {
  const ids = employeeIds.join(',')
  const query = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&employeeIds=${encodeURIComponent(ids)}`
  return requestJson<SchedulesRangeResponse>(`/api/admin/schedules/range?${query}`)
}

export function toggleScheduleDay(payload: {
  employeeId: number
  workDate: string
  isWorking: boolean
}): Promise<{ isWorking: boolean }> {
  return requestJson<{ isWorking: boolean }>('/api/admin/schedules/day', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}
