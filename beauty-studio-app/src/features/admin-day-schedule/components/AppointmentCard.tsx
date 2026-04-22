import { appointmentLineTotal } from '../appointmentMoney'
import type { AppointmentViewModel } from '../types'

interface AppointmentCardProps {
  appointment: AppointmentViewModel
  onEdit: (appointment: AppointmentViewModel) => void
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

export function AppointmentCard({ appointment, onEdit }: AppointmentCardProps) {
  const lineTotal = appointmentLineTotal(appointment)

  return (
    <article
      className={`appointment-card ${getStatusClass(appointment.statusId)}`}
      role="button"
      tabIndex={0}
      aria-label={`Редагувати запис: ${appointment.clientName}`}
      onClick={() => onEdit(appointment)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onEdit(appointment)
        }
      }}
    >
      <div className="appointment-card__top">
        <strong className="appointment-card__time">
          {formatTime(appointment.startDate)} - {formatTime(appointment.endDate)}
        </strong>
        <div className="appointment-card__top-right">
          <span className="appointment-card__status-name">{appointment.statusName}</span>
          <span className="appointment-card__amount">{lineTotal.toFixed(2)} ₴</span>
        </div>
      </div>
      <div className="appointment-card__client-block">
        <div className="appointment-card__client">{appointment.clientName}</div>
        {appointment.clientPhone ? <div className="appointment-card__phone">{appointment.clientPhone}</div> : null}
      </div>
      <div className="appointment-card__service">{appointment.serviceName}</div>
      {appointment.note ? <p className="appointment-card__note">{appointment.note}</p> : null}
    </article>
  )
}
