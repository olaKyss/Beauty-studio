import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  createAppointment,
  getAppointmentsByDate,
  getClientQuickView,
  getSchedulesByDate,
  upsertScheduleWindow,
  updateAppointment,
  updateAppointmentStatus,
} from './api'
import { APPOINTMENT_STATUS_OPTIONS } from './constants'
import { appointmentLineTotal } from './appointmentMoney'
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
}

interface EmployeeColumn {
  id: number
  name: string
  workStart: string | null
  workEnd: string | null
  breakStart: string | null
  breakEnd: string | null
}

interface WorkWindowDraft {
  employeeId: number
  employeeName: string
  startTime: string
  endTime: string
  hasBreak: boolean
  breakStartTime: string
  breakEndTime: string
}

function todayIsoDate(): string {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  return d.toISOString().slice(0, 10)
}

function addDays(dateIso: string, days: number): string {
  // Use midday to avoid DST/timezone off-by-one issues when converting to ISO.
  const date = new Date(`${dateIso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function addMinutesToDatetimeLocal(isoLocal: string, minutes: number): string {
  const date = new Date(isoLocal)
  if (Number.isNaN(date.getTime())) {
    return isoLocal
  }
  date.setMinutes(date.getMinutes() + minutes)
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60 * 1000)
  return local.toISOString().slice(0, 16)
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

function schedulesByEmployeeFromDay(schedules: DayWorkWindow[]): Record<number, DayWorkWindow[]> {
  return schedules.reduce<Record<number, DayWorkWindow[]>>((acc, schedule) => {
    const current = acc[schedule.employeeId] ?? []
    acc[schedule.employeeId] = [...current, schedule]
    return acc
  }, {})
}

function workWindowValidationMessage(
  draft: AppointmentDraft,
  schedulesByEmployee: Record<number, DayWorkWindow[]>,
): string | null {
  const windows = schedulesByEmployee[draft.employeeId]
  if (!windows || windows.length === 0) {
    return 'Обраний майстер не працює в цей день. Перевірте дату або графік роботи майстра.'
  }
  if (!isInsideWorkWindow(draft, schedulesByEmployee)) {
    return 'Час візиту не потрапляє в зміну майстра. Оберіть інший час або перевірте графік роботи.'
  }
  return null
}

export function AdminDaySchedulePage() {
  const [selectedDate, setSelectedDate] = useState<string>(todayIsoDate())
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all')
  const [selectedStatusId, setSelectedStatusId] = useState<string>('all')
  const [appointments, setAppointments] = useState<AppointmentViewModel[]>([])
  const [schedules, setSchedules] = useState<DayWorkWindow[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [isClientLoading, setIsClientLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [clientError, setClientError] = useState<string | null>(null)
  const [modal, setModal] = useState<ModalState>({ type: null })
  const [draftAppointment, setDraftAppointment] = useState<AppointmentDraft | null>(null)
  const [clientQuickView, setClientQuickView] = useState<ClientQuickView | null>(null)
  const [initialClientPhone, setInitialClientPhone] = useState<string | undefined>(undefined)
  const [workWindowDraft, setWorkWindowDraft] = useState<WorkWindowDraft | null>(null)
  /** Картка клієнта поверх модалки запису */
  const [clientOverlayFromAppointmentId, setClientOverlayFromAppointmentId] = useState<number | null>(null)

  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const pendingAppointmentDraftKey = 'pendingAppointmentDraft'
  const pendingAppointmentClientPhoneKey = 'pendingAppointmentClientPhone'

  const employeeColumns = useMemo<EmployeeColumn[]>(() => {
    const byEmployee = schedules.reduce<Record<number, DayWorkWindow[]>>((acc, schedule) => {
      const current = acc[schedule.employeeId] ?? []
      acc[schedule.employeeId] = [...current, schedule]
      return acc
    }, {})

    const map = new Map<number, EmployeeColumn>()

    Object.entries(byEmployee).forEach(([employeeIdRaw, windowsRaw]) => {
      const employeeId = Number(employeeIdRaw)
      const windows = windowsRaw.slice().sort((a, b) => a.startTime.localeCompare(b.startTime))
      const name = windows[0]?.employeeName ?? 'Майстер'

      const workStart = windows.reduce<string | null>((min, w) => (min == null || w.startTime < min ? w.startTime : min), null)
      const workEnd = windows.reduce<string | null>((max, w) => (max == null || w.endTime > max ? w.endTime : max), null)

      let breakStart: string | null = null
      let breakEnd: string | null = null
      if (windows.length === 2 && windows[0].endTime < windows[1].startTime) {
        breakStart = windows[0].endTime
        breakEnd = windows[1].startTime
      }

      map.set(employeeId, {
        id: employeeId,
        name,
        workStart,
        workEnd,
        breakStart,
        breakEnd,
      })
    })

    appointments.forEach((appointment) => {
      if (appointment.statusId === 5) {
        return
      }
      if (!map.has(appointment.employeeId)) {
        map.set(appointment.employeeId, {
          id: appointment.employeeId,
          name: appointment.employeeName,
          workStart: null,
          workEnd: null,
          breakStart: null,
          breakEnd: null,
        })
      }
    })

    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [appointments, schedules])

  const filteredAppointments = useMemo<AppointmentViewModel[]>(() => {
    return appointments.filter((appointment) => {
      if (appointment.statusId === 5) {
        return false
      }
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

  const workWindowsByEmployee = useMemo<Record<number, Array<{ startTime: string; endTime: string }>>>(() => {
    return schedules
      .filter((s) => s.workDate === selectedDate)
      .reduce<Record<number, Array<{ startTime: string; endTime: string }>>>((acc, s) => {
        const current = acc[s.employeeId] ?? []
        acc[s.employeeId] = [...current, { startTime: s.startTime, endTime: s.endTime }].sort((a, b) =>
          a.startTime.localeCompare(b.startTime),
        )
        return acc
      }, {})
  }, [schedules, selectedDate])

  /** Підтверджений, прийшов, виконано — у «Новий» / «Скасовано» гроші в денну суму не йдуть. */
  const dayRevenueTotals = useMemo(() => {
    const counted = filteredAppointments.filter((a) => a.statusId === 2 || a.statusId === 3 || a.statusId === 4)
    const byEmployee = counted.reduce<Record<number, number>>((acc, a) => {
      acc[a.employeeId] = (acc[a.employeeId] ?? 0) + appointmentLineTotal(a)
      return acc
    }, {})
    const total = counted.reduce((sum, a) => sum + appointmentLineTotal(a), 0)
    return { byEmployee, total }
  }, [filteredAppointments])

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

  const createdClientIdParam = searchParams.get('createdClientId')

  useEffect(() => {
    if (!createdClientIdParam) {
      return
    }

    const createdClientId = Number(createdClientIdParam)
    if (Number.isNaN(createdClientId)) {
      return
    }

    const draftJson = sessionStorage.getItem(pendingAppointmentDraftKey)
    if (!draftJson) {
      return
    }

    const phoneJson = sessionStorage.getItem(pendingAppointmentClientPhoneKey)

    try {
      const parsed = JSON.parse(draftJson) as AppointmentDraft
      if (!parsed) {
        return
      }

      if (!parsed.serviceLines?.length) {
        parsed.serviceLines = [{ serviceId: parsed.serviceId ?? 1, quantity: 1 }]
      }

      setDraftAppointment({ ...parsed, clientId: createdClientId })
      setInitialClientPhone(phoneJson ?? undefined)
      setModal({ type: 'create' })
    } catch {
      // ignore corrupted draft
    } finally {
      sessionStorage.removeItem(pendingAppointmentDraftKey)
      sessionStorage.removeItem(pendingAppointmentClientPhoneKey)
    }
  }, [createdClientIdParam, pendingAppointmentDraftKey, pendingAppointmentClientPhoneKey])

  const openCreateModal = () => {
    setInitialClientPhone(undefined)
    const defaultEmployeeId =
      selectedEmployeeId !== 'all'
        ? Number(selectedEmployeeId)
        : employeeColumns[0]?.id ?? schedules[0]?.employeeId ?? appointments[0]?.employeeId ?? 1

    setDraftAppointment({
      clientId: null,
      employeeId: defaultEmployeeId,
      serviceId: 1,
      serviceLines: [{ serviceId: 1, quantity: 1 }],
      startDate: `${selectedDate}T09:00`,
      endDate: `${selectedDate}T10:00`,
      statusId: 1,
      note: '',
      tagIds: [],
      equipment: [],
      totalAmount: 0,
      discountAmount: 0,
      fiscalReceipt: null,
    })
    setModal({ type: 'create' })
  }

  const openCreateModalAtSlot = (employeeId: number, startLocal: string): void => {
    setInitialClientPhone(undefined)
    setDraftAppointment({
      clientId: null,
      employeeId,
      serviceId: 1,
      serviceLines: [{ serviceId: 1, quantity: 1 }],
      startDate: startLocal,
      endDate: addMinutesToDatetimeLocal(startLocal, 60),
      statusId: 1,
      note: '',
      tagIds: [],
      equipment: [],
      totalAmount: 0,
      discountAmount: 0,
      fiscalReceipt: null,
    })
    setModal({ type: 'create' })
  }

  const openEditModal = (appointment: AppointmentViewModel) => {
    setDraftAppointment({
      clientId: appointment.clientId,
      employeeId: appointment.employeeId,
      serviceId: appointment.serviceId,
      serviceLines:
        appointment.serviceLines && appointment.serviceLines.length > 0
          ? appointment.serviceLines.map((l) => ({ serviceId: l.serviceId, quantity: l.quantity }))
          : [{ serviceId: appointment.serviceId, quantity: 1 }],
      startDate: toDateTimeInput(appointment.startDate),
      endDate: toDateTimeInput(appointment.endDate),
      statusId: appointment.statusId,
      note: appointment.note ?? '',
      tagIds: appointment.tags.map((tag) => tag.id),
      equipment: appointment.equipment.map((item) => ({ equipmentId: item.equipmentId, quantity: item.quantity })),
      totalAmount: appointment.totalAmount,
      discountAmount: appointment.discountAmount,
      fiscalReceipt: appointment.fiscalReceipt
        ? {
            receiptNumber: appointment.fiscalReceipt.receiptNumber,
            fiscalNumber: appointment.fiscalReceipt.fiscalNumber,
            paymentMethod: appointment.fiscalReceipt.paymentMethod,
            totalAmount: appointment.fiscalReceipt.totalAmount,
            issuedAt: toDateTimeInput(appointment.fiscalReceipt.issuedAt),
            isFiscalized: appointment.fiscalReceipt.isFiscalized,
          }
        : null,
    })
    setModal({ type: 'edit', appointmentId: appointment.id })
  }

  const clearAppointmentSaveError = useCallback(() => {
    setError(null)
  }, [])

  const closeAppointmentClientOverlay = (): void => {
    setClientOverlayFromAppointmentId(null)
    setClientQuickView(null)
    setClientError(null)
    setIsClientLoading(false)
  }

  const openClientFromAppointmentEditor = async (clientId: number): Promise<void> => {
    setClientError(null)
    setClientQuickView(null)
    setIsClientLoading(true)
    setClientOverlayFromAppointmentId(clientId)
    try {
      const details = await getClientQuickView(clientId)
      setClientQuickView(details)
    } catch (clientError) {
      const message = clientError instanceof Error ? clientError.message : 'Не вдалося завантажити картку клієнта.'
      setClientError(message)
    } finally {
      setIsClientLoading(false)
    }
  }

  const closeModal = () => {
    setModal({ type: null })
    setDraftAppointment(null)
    setClientQuickView(null)
    setIsClientLoading(false)
    setClientError(null)
    setInitialClientPhone(undefined)
    setError(null)
    setClientOverlayFromAppointmentId(null)
  }

  const handleAddClientFromAppointment = (phone: string): void => {
    const trimmed = phone.trim()
    if (!trimmed) {
      return
    }
    if (!draftAppointment) {
      return
    }

    sessionStorage.setItem(pendingAppointmentDraftKey, JSON.stringify(draftAppointment))
    sessionStorage.setItem(pendingAppointmentClientPhoneKey, trimmed)
    navigate(`/clients/new?phone=${encodeURIComponent(trimmed)}&returnToSchedule=1`)
  }

  const handleSaveAppointment = async (): Promise<void> => {
    if (!draftAppointment) {
      return
    }

    if (!draftAppointment.startDate || !draftAppointment.endDate) {
      setError('Оберіть час початку та закінчення.')
      return
    }

    if (draftAppointment.clientId == null) {
      setError('Оберіть клієнта за телефоном.')
      return
    }

    if (!draftAppointment.serviceLines?.length) {
      setError('Додайте хоча б одну послугу.')
      return
    }

    if (new Date(draftAppointment.startDate) >= new Date(draftAppointment.endDate)) {
      setError('Час закінчення має бути пізніше часу початку.')
      return
    }

    if (draftAppointment.discountAmount > draftAppointment.totalAmount) {
      setError('Знижка не може бути більшою за суму послуги.')
      return
    }

    if (hasTimeConflict(draftAppointment, appointments, modal.appointmentId)) {
      setError('Не можна створити запис на зайнятий час.')
      return
    }

    const workDate = draftAppointment.startDate.slice(0, 10)
    let daySchedules: DayWorkWindow[]
    try {
      daySchedules = await getSchedulesByDate(workDate)
    } catch {
      setError('Не вдалося перевірити графік майстра на обрану дату.')
      return
    }

    const schedulesForAppointmentDay = schedulesByEmployeeFromDay(daySchedules)
    const workMsg = workWindowValidationMessage(draftAppointment, schedulesForAppointmentDay)
    if (workMsg) {
      setError(workMsg)
      return
    }

    setIsSaving(true)
    setError(null)

    const payload: AppointmentDraft = {
      ...draftAppointment,
      startDate: toApiDateTime(draftAppointment.startDate),
      endDate: toApiDateTime(draftAppointment.endDate),
      fiscalReceipt: draftAppointment.fiscalReceipt
        ? {
            ...draftAppointment.fiscalReceipt,
            totalAmount: draftAppointment.fiscalReceipt.totalAmount || draftAppointment.totalAmount - draftAppointment.discountAmount,
            issuedAt: toApiDateTime(draftAppointment.fiscalReceipt.issuedAt),
            paymentMethod: draftAppointment.fiscalReceipt.paymentMethod || 'Картка',
          }
        : null,
    }

    try {
      if (modal.type === 'edit' && modal.appointmentId) {
        const updated = await updateAppointment(modal.appointmentId, payload)
        if (updated.statusId === 5) {
          setAppointments((prev) => prev.filter((item) => item.id !== updated.id))
        } else {
          setAppointments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
        }
      } else {
        const created = await createAppointment(payload)
        if (created.statusId !== 5) {
          setAppointments((prev) => [...prev, created].sort((a, b) => a.startDate.localeCompare(b.startDate)))
        }
      }

      closeModal()
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Не вдалося зберегти запис.'
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleStatusChange = async (appointmentId: number, statusId: number): Promise<boolean> => {
    const fallback = appointments
    if (statusId === 5) {
      setAppointments((prev) => prev.filter((item) => item.id !== appointmentId))
    } else {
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
    }

    try {
      await updateAppointmentStatus(appointmentId, statusId)
      return true
    } catch (statusError) {
      setAppointments(fallback)
      const message = statusError instanceof Error ? statusError.message : 'Не вдалося оновити статус.'
      setError(message)
      return false
    }
  }

  const handleCancelAppointment = async (
    appointment: AppointmentViewModel,
    options?: { closeEditorOnSuccess?: boolean },
  ): Promise<void> => {
    const confirmed = window.confirm(`Скасувати запис для ${appointment.clientName}?`)
    if (!confirmed) {
      return
    }

    const ok = await handleStatusChange(appointment.id, 5)
    if (ok && options?.closeEditorOnSuccess) {
      closeModal()
    }
  }

  const openWorkWindowEditor = (employeeId: number): void => {
    const emp = employeeColumns.find((e) => e.id === employeeId)
    const start = emp?.workStart ?? '10:00'
    const end = emp?.workEnd ?? '20:00'

    const windows = schedules
      .filter((s) => s.employeeId === employeeId && s.workDate === selectedDate)
      .slice()
      .sort((a, b) => a.startTime.localeCompare(b.startTime))

    // Якщо на день є 2 вікна — інтерпретуємо паузу між ними як "перерву"
    let hasBreak = false
    let breakStartTime = ''
    let breakEndTime = ''
    if (windows.length === 2 && windows[0].endTime < windows[1].startTime) {
      hasBreak = true
      breakStartTime = windows[0].endTime
      breakEndTime = windows[1].startTime
    }

    setWorkWindowDraft({
      employeeId,
      employeeName: emp?.name ?? 'Майстер',
      startTime: start,
      endTime: end,
      hasBreak,
      breakStartTime,
      breakEndTime,
    })
  }

  const saveWorkWindow = async (): Promise<void> => {
    if (!workWindowDraft) return
    setError(null)
    try {
      if (workWindowDraft.hasBreak) {
        if (!workWindowDraft.breakStartTime || !workWindowDraft.breakEndTime) {
          setError('Вкажіть час початку та кінця перерви.')
          return
        }
      }

      await upsertScheduleWindow({
        employeeId: workWindowDraft.employeeId,
        workDate: selectedDate,
        startTime: workWindowDraft.startTime,
        endTime: workWindowDraft.endTime,
        breakStartTime: workWindowDraft.hasBreak ? workWindowDraft.breakStartTime : null,
        breakEndTime: workWindowDraft.hasBreak ? workWindowDraft.breakEndTime : null,
      })
      await loadDayData(selectedDate)
      setWorkWindowDraft(null)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Не вдалося зберегти графік.'
      setError(msg)
    }
  }

  return (
    <section className="admin-content">
      <div className="admin-day-page">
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

          {error && modal.type !== 'create' && modal.type !== 'edit' ? (
            <div className="page-error">{error}</div>
          ) : null}
          {isLoading ? <div className="page-loading">Завантаження...</div> : null}

          {!isLoading && schedules.length === 0 && appointments.length === 0 ? (
            <EmptyDayState onCreate={openCreateModal} />
          ) : (
            <>
              <DayTimeline
                appointments={filteredAppointments}
                employees={filteredEmployees}
                totalsByEmployee={dayRevenueTotals.byEmployee}
                totalAll={dayRevenueTotals.total}
                dayIsoDate={selectedDate}
                workWindowsByEmployee={workWindowsByEmployee}
                onEmptySlotClick={openCreateModalAtSlot}
                onEditWorkWindow={openWorkWindowEditor}
                onEdit={openEditModal}
              />
            </>
          )}
      </div>

      {workWindowDraft ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal">
            <div className="modal__header">
              <div>
                <h2>Час роботи</h2>
                <p>{workWindowDraft.employeeName} • {selectedDate}</p>
              </div>
              <button
                type="button"
                className="modal__close-btn"
                onClick={() => setWorkWindowDraft(null)}
                aria-label="Закрити"
              >
                ✕
              </button>
            </div>

            <div className="modal__grid">
              <label>
                Початок
                <input
                  type="time"
                  step={900}
                  value={workWindowDraft.startTime}
                  onChange={(e) => setWorkWindowDraft((prev) => (prev ? { ...prev, startTime: e.target.value } : prev))}
                />
              </label>
              <label>
                Кінець
                <input
                  type="time"
                  step={900}
                  value={workWindowDraft.endTime}
                  onChange={(e) => setWorkWindowDraft((prev) => (prev ? { ...prev, endTime: e.target.value } : prev))}
                />
              </label>

              <label>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={workWindowDraft.hasBreak}
                    onChange={(e) =>
                      setWorkWindowDraft((prev) => (prev ? { ...prev, hasBreak: e.target.checked } : prev))
                    }
                  />
                  Перерва
                </span>
              </label>

              <label>
                Перерва з
                <input
                  type="time"
                  step={900}
                  value={workWindowDraft.breakStartTime}
                  disabled={!workWindowDraft.hasBreak}
                  placeholder="Напр. 13:00"
                  onChange={(e) =>
                    setWorkWindowDraft((prev) => (prev ? { ...prev, breakStartTime: e.target.value } : prev))
                  }
                />
              </label>

              <label>
                Перерва до
                <input
                  type="time"
                  step={900}
                  value={workWindowDraft.breakEndTime}
                  disabled={!workWindowDraft.hasBreak}
                  onChange={(e) =>
                    setWorkWindowDraft((prev) => (prev ? { ...prev, breakEndTime: e.target.value } : prev))
                  }
                />
              </label>
            </div>

            <div className="modal__footer">
              <button type="button" className="modal__btn modal__btn--ghost" onClick={() => setWorkWindowDraft(null)}>
                Скасувати
              </button>
              <button type="button" className="modal__btn modal__btn--primary" onClick={() => void saveWorkWindow()}>
                Зберегти
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {(modal.type === 'create' || modal.type === 'edit') && draftAppointment ? (
        <CreateEditAppointmentModal
          mode={modal.type}
          appointmentId={modal.type === 'edit' ? modal.appointmentId : undefined}
          draft={draftAppointment}
          statusOptions={APPOINTMENT_STATUS_OPTIONS}
          editClientName={
            modal.type === 'edit' && modal.appointmentId
              ? appointments.find((a) => a.id === modal.appointmentId)?.clientName
              : undefined
          }
          onChange={setDraftAppointment}
          onClose={closeModal}
          initialClientPhone={initialClientPhone}
          onAddClient={handleAddClientFromAppointment}
          onSave={() => void handleSaveAppointment()}
          isSaving={isSaving}
          saveError={error}
          onClearSaveError={clearAppointmentSaveError}
          onOpenClient={(clientId) => void openClientFromAppointmentEditor(clientId)}
          onCancelRecord={
            modal.type === 'edit' && modal.appointmentId
              ? () => {
                  const appt = appointments.find((a) => a.id === modal.appointmentId)
                  if (!appt) {
                    return
                  }
                  return void handleCancelAppointment(appt, { closeEditorOnSuccess: true })
                }
              : undefined
          }
        />
      ) : null}

      {clientOverlayFromAppointmentId != null ? (
        <ClientQuickViewModal
          stacked
          client={clientQuickView}
          isLoading={isClientLoading}
          error={clientError}
          onClose={closeAppointmentClientOverlay}
          onEdit={() => navigate(`/clients/${clientOverlayFromAppointmentId}/edit`)}
        />
      ) : null}
    </section>
  )
}
