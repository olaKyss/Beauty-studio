import type { AppointmentStatusOption, AppointmentViewModel } from '../types'

interface AppointmentCardProps {
  appointment: AppointmentViewModel
  statusOptions: AppointmentStatusOption[]
  onEdit: (appointment: AppointmentViewModel) => void
  onStatusChange: (appointmentId: number, statusId: number) => void
  onCancel: (appointment: AppointmentViewModel) => void
  onOpenClient: (clientId: number) => void
}

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
}

function getStatusClass(statusId: number): string {
  switch (statusId) {
    case 1:
      return 'appointment-card--new'
    case 2:
      return 'appointment-card--confirmed'
    case 3:
      return 'appointment-card--arrived'
    case 4:
      return 'appointment-card--done'
    case 5:
      return 'appointment-card--canceled'
    default:
      return ''
  }
}

export function AppointmentCard({
  appointment,
  statusOptions,
  onEdit,
  onStatusChange,
  onCancel,
  onOpenClient,
}: AppointmentCardProps) {
  return (
    <article className={`appointment-card ${getStatusClass(appointment.statusId)}`}>
      <div className="appointment-card__top">
        <strong className="appointment-card__time">
          {formatTime(appointment.startDate)} - {formatTime(appointment.endDate)}
        </strong>
        <span className="appointment-card__status-name">{appointment.statusName}</span>
      </div>
      <div className="appointment-card__client">{appointment.clientName}</div>
      <div className="appointment-card__service">{appointment.serviceName}</div>
      {appointment.note ? <p className="appointment-card__note">{appointment.note}</p> : null}

      <div className="appointment-card__actions">
        <button type="button" onClick={() => onEdit(appointment)}>
          Ред.
        </button>
        <button type="button" onClick={() => onOpenClient(appointment.clientId)}>
          Клієнт
        </button>
        <button type="button" onClick={() => onCancel(appointment)}>
          Скас.
        </button>
      </div>

      <label className="appointment-card__status">
        <select
          value={appointment.statusId}
          onChange={(event) => onStatusChange(appointment.id, Number(event.target.value))}
        >
          {statusOptions.map((status) => (
            <option key={status.id} value={status.id}>
              {status.name}
            </option>
          ))}
        </select>
      </label>
    </article>
  )
}
