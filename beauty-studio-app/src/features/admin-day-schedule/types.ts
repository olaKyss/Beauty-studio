export type ModalType = 'create' | 'edit' | 'client' | null

export interface AppointmentViewModel {
  id: number
  clientId: number
  clientName: string
  employeeId: number
  employeeName: string
  serviceId: number
  serviceName: string
  startDate: string
  endDate: string
  statusId: number
  statusName: string
  note: string | null
}

export interface DayWorkWindow {
  id: number
  employeeId: number
  employeeName: string
  workDate: string
  startTime: string
  endTime: string
}

export interface AppointmentDraft {
  clientId: number
  employeeId: number
  serviceId: number
  startDate: string
  endDate: string
  statusId: number
  note: string
}

export interface ClientAppointmentItem {
  id: number
  startDate: string
  endDate: string
  serviceName: string
  employeeName: string
  statusName: string
}

export interface ClientQuickView {
  id: number
  firstName: string
  lastName: string
  note: string | null
  referralSource: string | null
  birthDate: string | null
  latestAppointments: ClientAppointmentItem[]
}

export interface AppointmentStatusOption {
  id: number
  name: string
}
