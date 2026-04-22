import { AppointmentCard } from './AppointmentCard'
import type { AppointmentViewModel } from '../types'

interface EmployeeColumn {
  id: number
  name: string
  workStart: string | null
  workEnd: string | null
  breakStart?: string | null
  breakEnd?: string | null
}

interface DayTimelineProps {
  appointments: AppointmentViewModel[]
  employees: EmployeeColumn[]
  totalsByEmployee?: Record<number, number>
  totalAll?: number
  /** Дата дня у форматі yyyy-MM-dd (для кліку по вільному слоту) */
  dayIsoDate: string
  /** Реальні вікна роботи на день (1-2). Два вікна = перерва між ними. */
  workWindowsByEmployee?: Record<number, Array<{ startTime: string; endTime: string }>>
  /** Клік по вільному місцю в колонці майстра — відкрити новий запис з цим часом початку */
  onEmptySlotClick?: (employeeId: number, startLocal: string) => void
  onEditWorkWindow?: (employeeId: number) => void
  onEdit: (appointment: AppointmentViewModel) => void
}

const PIXELS_PER_MINUTE = 1.2
const STACK_OFFSET = 10
const TIME_GUTTER_PX = 46
const TIME_TICK_BELOW_LINE_PX = 3

interface PositionedAppointment {
  appointment: AppointmentViewModel
  top: number
  height: number
  stackLevel: number
}

function buildHourSlots(startHour: number, endHour: number): string[] {
  const slots: string[] = []
  for (let hour = startHour; hour <= endHour; hour += 1) {
    slots.push(`${hour.toString().padStart(2, '0')}:00`)
  }
  return slots
}

function buildQuarterSlots(startMinutes: number, endMinutes: number): string[] {
  const out: string[] = []
  const start = Math.floor(startMinutes / 15) * 15
  const end = Math.ceil(endMinutes / 15) * 15
  for (let m = start; m <= end; m += 15) {
    const h = Math.floor(m / 60)
    const mm = m % 60
    out.push(`${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`)
  }
  return out
}

function minutesFromHHmm(value: string): number {
  const m = /^(\d{2}):(\d{2})$/.exec(value.trim())
  if (!m) return 0
  return Number(m[1]) * 60 + Number(m[2])
}

function toMinutes(value: string): number {
  const date = new Date(value)
  return date.getHours() * 60 + date.getMinutes()
}

function getPositionedAppointments(
  appointments: AppointmentViewModel[],
  dayStartMinutes: number,
  dayEndMinutes: number,
): PositionedAppointment[] {
  const sorted = [...appointments].sort((a, b) => a.startDate.localeCompare(b.startDate))
  const activeLanes: number[] = []

  return sorted.map((appointment) => {
    const start = Math.max(toMinutes(appointment.startDate), dayStartMinutes)
    const end = Math.min(toMinutes(appointment.endDate), dayEndMinutes)
    const duration = Math.max(end - start, 30)

    let lane = 0
    while (lane < activeLanes.length && activeLanes[lane] > start) {
      lane += 1
    }
    activeLanes[lane] = end

    return {
      appointment,
      top: (start - dayStartMinutes) * PIXELS_PER_MINUTE,
      height: duration * PIXELS_PER_MINUTE,
      stackLevel: lane,
    }
  })
}

function clickYToStartLocal(
  clientY: number,
  columnTop: number,
  dayIsoDate: string,
  dayStartMinutes: number,
  dayEndMinutes: number,
): string {
  const y = clientY - columnTop
  const minutesFromDayStart = y / PIXELS_PER_MINUTE
  const rawMinutes = dayStartMinutes + minutesFromDayStart
  const snapped = Math.round(rawMinutes / 15) * 15
  const maxStart = dayEndMinutes - 15
  const clamped = Math.max(dayStartMinutes, Math.min(snapped, maxStart))
  const hours = Math.floor(clamped / 60)
  const mins = clamped % 60
  return `${dayIsoDate}T${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

function timeToMinutesHHmm(value: string | null): number | null {
  if (!value) return null
  const m = /^(\d{2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const h = Number(m[1])
  const mm = Number(m[2])
  if (!Number.isFinite(h) || !Number.isFinite(mm) || h < 0 || h > 23 || mm < 0 || mm > 59) return null
  return h * 60 + mm
}

function buildBlockedRanges(
  windows: Array<{ start: number; end: number }>,
  dayStart: number,
  dayEnd: number,
): Array<{ start: number; end: number; kind: 'closed' | 'break' }> {
  if (windows.length === 0) {
    return [{ start: dayStart, end: dayEnd, kind: 'closed' }]
  }

  const sorted = windows
    .slice()
    .sort((a, b) => a.start - b.start)
    .filter((w) => w.end > w.start)

  const out: Array<{ start: number; end: number; kind: 'closed' | 'break' }> = []

  const first = sorted[0]
  if (dayStart < first.start) {
    out.push({ start: dayStart, end: first.start, kind: 'closed' })
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (a.end < b.start) {
      out.push({ start: a.end, end: b.start, kind: 'break' })
    }
  }

  const last = sorted[sorted.length - 1]
  if (last.end < dayEnd) {
    out.push({ start: last.end, end: dayEnd, kind: 'closed' })
  }

  return out.filter((r) => r.end > r.start)
}

function isAllowedStart(startMinutes: number, windows: Array<{ start: number; end: number }>): boolean {
  // Дозволяємо старт, якщо він потрапляє в будь-яке робоче вікно і є мінімум 15 хв до кінця вікна.
  return windows.some((w) => w.start <= startMinutes && startMinutes <= w.end - 15)
}

export function DayTimeline({
  appointments,
  employees,
  totalsByEmployee,
  totalAll,
  dayIsoDate,
  workWindowsByEmployee,
  onEmptySlotClick,
  onEditWorkWindow,
  onEdit,
}: DayTimelineProps) {
  const bounds = employees.reduce<{ start: number; end: number } | null>((acc, e) => {
    const s = timeToMinutesHHmm(e.workStart)
    const en = timeToMinutesHHmm(e.workEnd)
    if (s == null || en == null) {
      return acc
    }
    if (!acc) return { start: s, end: en }
    return { start: Math.min(acc.start, s), end: Math.max(acc.end, en) }
  }, null)

  // Показуємо день рівно в межах графіка майстрів (без буфера),
  // щоб шкала починалась/закінчувалась там, де реально працюють.
  const dayStartMinutes = Math.max(0, Math.floor((bounds?.start ?? 9 * 60) / 15) * 15)
  const dayEndMinutes = Math.min(24 * 60, Math.ceil((bounds?.end ?? 18 * 60) / 15) * 15)
  const quarterSlots = buildQuarterSlots(dayStartMinutes, dayEndMinutes)
  const hourSlots = buildHourSlots(Math.floor(dayStartMinutes / 60), Math.ceil(dayEndMinutes / 60))
  const boardHeight = (dayEndMinutes - dayStartMinutes) * PIXELS_PER_MINUTE

  return (
    <section className="day-board">
      <div className="day-board__header">
        <div className="day-board__masters">
          {employees.length === 0 ? (
            <div className="day-board__master-title">
              <div className="day-board__master-title-main">
                <strong>Немає майстрів для відображення</strong>
                <span>Зміни фільтр або обери іншу дату</span>
              </div>
            </div>
          ) : (
            employees.map((employee) => (
              <div key={employee.id} className="day-board__master-title">
                <div className="day-board__master-title-main">
                  <button
                    type="button"
                    className="day-board__master-name"
                    onClick={() => onEditWorkWindow?.(employee.id)}
                    title="Натисніть, щоб змінити час роботи"
                  >
                    {employee.name}
                  </button>
                  {employee.workStart && employee.workEnd ? (
                    <span>
                      {employee.workStart} - {employee.workEnd}
                    </span>
                  ) : (
                    <span>Графік не задано</span>
                  )}
                  {employee.breakStart && employee.breakEnd ? (
                    <span>
                      Перерва: {employee.breakStart} - {employee.breakEnd}
                    </span>
                  ) : null}
                </div>
                <span className="day-board__master-total" title="Сума записів за день">
                  {((totalsByEmployee?.[employee.id] ?? 0) as number).toFixed(2)} ₴
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="day-board__body">
        <div className="day-board__columns">
          {employees.map((employee) => {
            const employeeAppointments = appointments.filter((item) => item.employeeId === employee.id)
            const positioned = getPositionedAppointments(employeeAppointments, dayStartMinutes, dayEndMinutes)
            const windowsRaw = workWindowsByEmployee?.[employee.id] ?? []
            const windows = windowsRaw
              .map((w) => ({
                start: timeToMinutesHHmm(w.startTime) ?? 0,
                end: timeToMinutesHHmm(w.endTime) ?? 0,
              }))
              .filter((w) => w.end > w.start)
              .sort((a, b) => a.start - b.start)

            const blocked = buildBlockedRanges(windows, dayStartMinutes, dayEndMinutes)

            return (
              <div key={employee.id} className="day-board__column" style={{ height: `${boardHeight}px` }}>
                <div className="day-board__time-gutter" aria-hidden>
                  {quarterSlots.map((slot) => {
                    const minutes = minutesFromHHmm(slot)
                    if (minutes < dayStartMinutes || minutes > dayEndMinutes) return null
                    // Щоб підпис не "зʼїжджав" і не обрізався по краях — не малюємо останню мітку на endTime,
                    // і тримаємо всі підписи всередині колонки з невеликим відступом.
                    if (minutes === dayEndMinutes) return null

                    // Підпис ставимо "під рисочкою", не навпроти.
                    const top = (minutes - dayStartMinutes) * PIXELS_PER_MINUTE + TIME_TICK_BELOW_LINE_PX
                    const isHalfHour = minutes % 30 === 0

                    return (
                      <div
                        key={`${employee.id}-t-${slot}`}
                        className={`day-board__time-tick${isHalfHour ? ' is-half-hour' : ''}`}
                        style={{ top: `${top}px` }}
                      >
                        {slot}
                      </div>
                    )
                  })}
                </div>

                {hourSlots.map((slot) => (
                  <div key={`${employee.id}-${slot}`} className="day-board__hour-line" />
                ))}

                {onEmptySlotClick ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    className="day-board__slot-click-layer"
                    aria-label="Додати запис на вільний час"
                    title="Натисніть, щоб додати запис"
                    onClick={(event) => {
                      const rect = event.currentTarget.getBoundingClientRect()
                      const startLocal = clickYToStartLocal(event.clientY, rect.top, dayIsoDate, dayStartMinutes, dayEndMinutes)
                      const startMinutes = minutesFromHHmm(startLocal.slice(11, 16))
                      // Якщо клік поза графіком (після кінця/в перерву) — ігноруємо.
                      if (windows.length > 0 && !isAllowedStart(startMinutes, windows)) {
                        return
                      }
                      onEmptySlotClick(employee.id, startLocal)
                    }}
                  />
                ) : null}

                {blocked.map((r) => (
                  <div
                    key={`${employee.id}-blocked-${r.start}-${r.end}-${r.kind}`}
                    className="day-board__blocked-range"
                    title="Неробочий час"
                    style={{
                      top: `${(r.start - dayStartMinutes) * PIXELS_PER_MINUTE}px`,
                      height: `${(r.end - r.start) * PIXELS_PER_MINUTE}px`,
                    }}
                  />
                ))}

                {positioned.map(({ appointment, top, height, stackLevel }) => (
                  <div
                    key={appointment.id}
                    className="day-board__appointment"
                    style={{
                      top: `${top}px`,
                      height: `${height}px`,
                      left: `${TIME_GUTTER_PX + 4 + stackLevel * STACK_OFFSET}px`,
                      right: `${4}px`,
                    }}
                  >
                    <AppointmentCard appointment={appointment} onEdit={onEdit} />
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>

      <div className="day-board__grand-total">Загалом за день: {(totalAll ?? 0).toFixed(2)} ₴</div>
    </section>
  )
}
