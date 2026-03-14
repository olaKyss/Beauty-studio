import { useEffect, useMemo, useState } from 'react'
import {
  createAppointment,
  getAppointmentsByDate,
  getClientQuickView,
  getSchedulesByDate,
  updateAppointment,
  updateAppointmentStatus,
} from './api'
import { APPOINTMENT_STATUS_OPTIONS } from './constants'
import type { AppointmentDraft, AppointmentViewModel, ClientQuickView, DayWorkWindow, ModalType } from './types'
import { DayTimeline } from './components/DayTimeline'
import { EmptyDayState } from './components/EmptyDayState'
import { ScheduleToolbar } from './components/ScheduleToolbar'
import { CreateEditAppointmentModal } from './components/CreateEditAppointmentModal'
import { ClientQuickViewModal } from './components/ClientQuickViewModal'
import './adminDaySchedule.css'

interface ModalState {
  type: ModalType
  appointmentId?: number
  clientId?: number
}

interface EmployeeColumn {
  id: number
  name: string
  workStart: string | null
  workEnd: string | null
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function addDays(dateIso: string, days: number): string {
  const date = new Date(`${dateIso}T00:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function toDateTimeInput(value: string): string {
  const date = new Date(value)
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60 * 1000)
  return local.toISOString().slice(0, 16)
}

function toApiDateTime(value: string): string {
  return `${value}:00`
}

function hasTimeConflict(draft: AppointmentDraft, appointments: AppointmentViewModel[], currentId?: number): boolean {
  const draftStart = new Date(toApiDateTime(draft.startDate)).getTime()
  const draftEnd = new Date(toApiDateTime(draft.endDate)).getTime()

  return appointments.some((appointment) => {
    if (currentId && appointment.id === currentId) {
      return false
    }
    if (appointment.employeeId !== draft.employeeId || appointment.statusId === 5) {
      return false
    }

    const start = new Date(appointment.startDate).getTime()
    const end = new Date(appointment.endDate).getTime()
    return start < draftEnd && draftStart < end
  })
}

function isInsideWorkWindow(draft: AppointmentDraft, schedulesByEmployee: Record<number, DayWorkWindow[]>): boolean {
  const windows = schedulesByEmployee[draft.employeeId]
  if (!windows || windows.length === 0) {
    return false
  }

  const draftStart = draft.startDate.slice(11, 16)
  const draftEnd = draft.endDate.slice(11, 16)
  return windows.some((window) => window.startTime <= draftStart && window.endTime >= draftEnd)
}

export function AdminDaySchedulePage() {
  const [selectedDate, setSelectedDate] = useState<string>(todayIsoDate())
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all')
  const [selectedStatusId, setSelectedStatusId] = useState<string>('all')
  const [appointments, setAppointments] = useState<AppointmentViewModel[]>([])
  const [schedules, setSchedules] = useState<DayWorkWindow[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<ModalState>({ type: null })
  const [draftAppointment, setDraftAppointment] = useState<AppointmentDraft | null>(null)
  const [clientQuickView, setClientQuickView] = useState<ClientQuickView | null>(null)

  const schedulesByEmployee = useMemo<Record<number, DayWorkWindow[]>>(() => {
    return schedules.reduce<Record<number, DayWorkWindow[]>>((acc, schedule) => {
      const current = acc[schedule.employeeId] ?? []
      acc[schedule.employeeId] = [...current, schedule]
      return acc
    }, {})
  }, [schedules])

  const employeeColumns = useMemo<EmployeeColumn[]>(() => {
    const map = new Map<number, EmployeeColumn>()

    schedules.forEach((schedule) => {
      const existing = map.get(schedule.employeeId)
      if (!existing) {
        map.set(schedule.employeeId, {
          id: schedule.employeeId,
          name: schedule.employeeName,
          workStart: schedule.startTime,
          workEnd: schedule.endTime,
        })
        return
      }

      map.set(schedule.employeeId, {
        ...existing,
        workStart: existing.workStart && existing.workStart < schedule.startTime ? existing.workStart : schedule.startTime,
        workEnd: existing.workEnd && existing.workEnd > schedule.endTime ? existing.workEnd : schedule.endTime,
      })
    })

    appointments.forEach((appointment) => {
      if (!map.has(appointment.employeeId)) {
        map.set(appointment.employeeId, {
          id: appointment.employeeId,
          name: appointment.employeeName,
          workStart: null,
          workEnd: null,
        })
      }
    })

    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [appointments, schedules])

  const filteredAppointments = useMemo<AppointmentViewModel[]>(() => {
    return appointments.filter((appointment) => {
      const employeeMatches = selectedEmployeeId === 'all' || appointment.employeeId === Number(selectedEmployeeId)
      const statusMatches = selectedStatusId === 'all' || appointment.statusId === Number(selectedStatusId)
      return employeeMatches && statusMatches
    })
  }, [appointments, selectedEmployeeId, selectedStatusId])

  const filteredEmployees = useMemo<EmployeeColumn[]>(() => {
    if (selectedEmployeeId === 'all') {
      return employeeColumns
    }
    return employeeColumns.filter((employee) => employee.id === Number(selectedEmployeeId))
  }, [employeeColumns, selectedEmployeeId])

  useEffect(() => {
    if (selectedEmployeeId === 'all') {
      return
    }
    const exists = employeeColumns.some((employee) => employee.id === Number(selectedEmployeeId))
    if (!exists) {
      setSelectedEmployeeId('all')
    }
  }, [employeeColumns, selectedEmployeeId])

  const loadDayData = async (date: string): Promise<void> => {
    setIsLoading(true)
    setError(null)

    try {
      const [dayAppointments, daySchedules] = await Promise.all([
        getAppointmentsByDate(date),
        getSchedulesByDate(date),
      ])
      setAppointments(dayAppointments)
      setSchedules(daySchedules)
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'Не вдалося завантажити записи на день.'
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadDayData(selectedDate)
  }, [selectedDate])

  const openCreateModal = () => {
    const defaultEmployeeId =
      selectedEmployeeId !== 'all'
        ? Number(selectedEmployeeId)
        : employeeColumns[0]?.id ?? schedules[0]?.employeeId ?? appointments[0]?.employeeId ?? 1

    setDraftAppointment({
      clientId: 1,
      employeeId: defaultEmployeeId,
      serviceId: 1,
      startDate: `${selectedDate}T09:00`,
      endDate: `${selectedDate}T10:00`,
      statusId: 1,
      note: '',
    })
    setModal({ type: 'create' })
  }

  const openEditModal = (appointment: AppointmentViewModel) => {
    setDraftAppointment({
      clientId: appointment.clientId,
      employeeId: appointment.employeeId,
      serviceId: appointment.serviceId,
      startDate: toDateTimeInput(appointment.startDate),
      endDate: toDateTimeInput(appointment.endDate),
      statusId: appointment.statusId,
      note: appointment.note ?? '',
    })
    setModal({ type: 'edit', appointmentId: appointment.id })
  }

  const closeModal = () => {
    setModal({ type: null })
    setDraftAppointment(null)
    setClientQuickView(null)
  }

  const handleSaveAppointment = async (): Promise<void> => {
    if (!draftAppointment) {
      return
    }

    if (!draftAppointment.startDate || !draftAppointment.endDate) {
      setError('Оберіть час початку та закінчення.')
      return
    }

    if (new Date(draftAppointment.startDate) >= new Date(draftAppointment.endDate)) {
      setError('Час закінчення має бути пізніше часу початку.')
      return
    }

    if (hasTimeConflict(draftAppointment, appointments, modal.appointmentId)) {
      setError('Не можна створити запис на зайнятий час.')
      return
    }

    if (!isInsideWorkWindow(draftAppointment, schedulesByEmployee)) {
      setError('Час запису поза графіком роботи майстра.')
      return
    }

    setIsSaving(true)
    setError(null)

    const payload: AppointmentDraft = {
      ...draftAppointment,
      startDate: toApiDateTime(draftAppointment.startDate),
      endDate: toApiDateTime(draftAppointment.endDate),
    }

    try {
      if (modal.type === 'edit' && modal.appointmentId) {
        const updated = await updateAppointment(modal.appointmentId, payload)
        setAppointments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      } else {
        const created = await createAppointment(payload)
        setAppointments((prev) => [...prev, created].sort((a, b) => a.startDate.localeCompare(b.startDate)))
      }

      closeModal()
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Не вдалося зберегти запис.'
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleStatusChange = async (appointmentId: number, statusId: number): Promise<void> => {
    const fallback = appointments
    setAppointments((prev) =>
      prev.map((item) =>
        item.id === appointmentId
          ? {
              ...item,
              statusId,
              statusName: APPOINTMENT_STATUS_OPTIONS.find((status) => status.id === statusId)?.name ?? item.statusName,
            }
          : item,
      ),
    )

    try {
      await updateAppointmentStatus(appointmentId, statusId)
    } catch (statusError) {
      setAppointments(fallback)
      const message = statusError instanceof Error ? statusError.message : 'Не вдалося оновити статус.'
      setError(message)
    }
  }

  const handleCancelAppointment = async (appointment: AppointmentViewModel): Promise<void> => {
    const confirmed = window.confirm(`Скасувати запис для ${appointment.clientName}?`)
    if (!confirmed) {
      return
    }

    await handleStatusChange(appointment.id, 5)
  }

  const handleOpenClient = async (clientId: number): Promise<void> => {
    setError(null)
    setModal({ type: 'client', clientId })

    try {
      const details = await getClientQuickView(clientId)
      setClientQuickView(details)
    } catch (clientError) {
      const message = clientError instanceof Error ? clientError.message : 'Не вдалося завантажити картку клієнта.'
      setError(message)
      setModal({ type: null })
    }
  }

  return (
    <main className="admin-day-page">
      <ScheduleToolbar
        selectedDate={selectedDate}
        selectedEmployeeId={selectedEmployeeId}
        selectedStatusId={selectedStatusId}
        employeeOptions={employeeColumns.map((employee) => ({ id: employee.id, name: employee.name }))}
        statusOptions={APPOINTMENT_STATUS_OPTIONS}
        onDateChange={setSelectedDate}
        onEmployeeChange={setSelectedEmployeeId}
        onStatusChange={setSelectedStatusId}
        onPrevDay={() => setSelectedDate((current) => addDays(current, -1))}
        onNextDay={() => setSelectedDate((current) => addDays(current, 1))}
        onToday={() => setSelectedDate(todayIsoDate())}
        onCreateClick={openCreateModal}
      />

      {error ? <div className="page-error">{error}</div> : null}
      {isLoading ? <div className="page-loading">Завантаження...</div> : null}

      {!isLoading && schedules.length === 0 && appointments.length === 0 ? (
        <EmptyDayState onCreate={openCreateModal} />
      ) : (
        <DayTimeline
          appointments={filteredAppointments}
          employees={filteredEmployees}
          statusOptions={APPOINTMENT_STATUS_OPTIONS}
          onEdit={openEditModal}
          onStatusChange={(appointmentId, statusId) => void handleStatusChange(appointmentId, statusId)}
          onCancel={(appointment) => void handleCancelAppointment(appointment)}
          onOpenClient={(clientId) => void handleOpenClient(clientId)}
        />
      )}

      {(modal.type === 'create' || modal.type === 'edit') && draftAppointment ? (
        <CreateEditAppointmentModal
          mode={modal.type}
          draft={draftAppointment}
          statusOptions={APPOINTMENT_STATUS_OPTIONS}
          onChange={setDraftAppointment}
          onClose={closeModal}
          onSave={() => void handleSaveAppointment()}
          isSaving={isSaving}
        />
      ) : null}

      {modal.type === 'client' ? <ClientQuickViewModal client={clientQuickView} onClose={closeModal} /> : null}
    </main>
  )
}
