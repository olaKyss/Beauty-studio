import { AppointmentCard } from './AppointmentCard'
import type { AppointmentStatusOption, AppointmentViewModel } from '../types'

interface EmployeeColumn {
  id: number
  name: string
  workStart: string | null
  workEnd: string | null
}

interface DayTimelineProps {
  appointments: AppointmentViewModel[]
  employees: EmployeeColumn[]
  statusOptions: AppointmentStatusOption[]
  onEdit: (appointment: AppointmentViewModel) => void
  onStatusChange: (appointmentId: number, statusId: number) => void
  onCancel: (appointment: AppointmentViewModel) => void
  onOpenClient: (clientId: number) => void
}

const DAY_START_HOUR = 8
const DAY_END_HOUR = 21
const PIXELS_PER_MINUTE = 1.2
const STACK_OFFSET = 10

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

function toMinutes(value: string): number {
  const date = new Date(value)
  return date.getHours() * 60 + date.getMinutes()
}

function getPositionedAppointments(appointments: AppointmentViewModel[]): PositionedAppointment[] {
  const dayStart = DAY_START_HOUR * 60
  const dayEnd = (DAY_END_HOUR + 1) * 60
  const sorted = [...appointments].sort((a, b) => a.startDate.localeCompare(b.startDate))
  const activeLanes: number[] = []

  return sorted.map((appointment) => {
    const start = Math.max(toMinutes(appointment.startDate), dayStart)
    const end = Math.min(toMinutes(appointment.endDate), dayEnd)
    const duration = Math.max(end - start, 30)

    let lane = 0
    while (lane < activeLanes.length && activeLanes[lane] > start) {
      lane += 1
    }
    activeLanes[lane] = end

    return {
      appointment,
      top: (start - dayStart) * PIXELS_PER_MINUTE,
      height: duration * PIXELS_PER_MINUTE,
      stackLevel: lane,
    }
  })
}

export function DayTimeline({
  appointments,
  employees,
  statusOptions,
  onEdit,
  onStatusChange,
  onCancel,
  onOpenClient,
}: DayTimelineProps) {
  const slots = buildHourSlots(DAY_START_HOUR, DAY_END_HOUR)
  const boardHeight = (DAY_END_HOUR + 1 - DAY_START_HOUR) * 60 * PIXELS_PER_MINUTE

  return (
    <section className="day-board">
      <div className="day-board__header">
        <div className="day-board__time-head">Час</div>
        <div className="day-board__masters">
          {employees.length === 0 ? (
            <div className="day-board__master-title">
              <strong>Немає майстрів для відображення</strong>
              <span>Зміни фільтр або обери іншу дату</span>
            </div>
          ) : (
            employees.map((employee) => (
              <div key={employee.id} className="day-board__master-title">
                <strong>{employee.name}</strong>
                {employee.workStart && employee.workEnd ? (
                  <span>
                    {employee.workStart} - {employee.workEnd}
                  </span>
                ) : (
                  <span>Графік не задано</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="day-board__body">
        <div className="day-board__time-axis" style={{ height: `${boardHeight}px` }}>
          {slots.map((slot) => (
            <div key={slot} className="day-board__time-row">
              {slot}
            </div>
          ))}
        </div>

        <div className="day-board__columns">
          {employees.map((employee) => {
            const employeeAppointments = appointments.filter((item) => item.employeeId === employee.id)
            const positioned = getPositionedAppointments(employeeAppointments)

            return (
              <div key={employee.id} className="day-board__column" style={{ height: `${boardHeight}px` }}>
                {slots.map((slot) => (
                  <div key={`${employee.id}-${slot}`} className="day-board__hour-line" />
                ))}

                {positioned.map(({ appointment, top, height, stackLevel }) => (
                  <div
                    key={appointment.id}
                    className="day-board__appointment"
                    style={{
                      top: `${top}px`,
                      height: `${height}px`,
                      left: `${4 + stackLevel * STACK_OFFSET}px`,
                      right: `${4}px`,
                    }}
                  >
                    <AppointmentCard
                      appointment={appointment}
                      statusOptions={statusOptions}
                      onEdit={onEdit}
                      onStatusChange={onStatusChange}
                      onCancel={onCancel}
                      onOpenClient={onOpenClient}
                    />
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
