import type { ClientQuickView } from '../types'

interface ClientQuickViewModalProps {
  client: ClientQuickView | null
  onClose: () => void
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('uk-UA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ClientQuickViewModal({ client, onClose }: ClientQuickViewModalProps) {
  if (!client) {
    return null
  }

  return (
    <div className="modal-backdrop">
      <section className="modal">
        <header className="modal__header">
          <h2>
            Клієнт: {client.firstName} {client.lastName}
          </h2>
          <button type="button" onClick={onClose}>
            Закрити
          </button>
        </header>

        <div className="client-quick-view">
          <p>Дата народження: {client.birthDate ?? '—'}</p>
          <p>Джерело: {client.referralSource ?? '—'}</p>
          <p>Нотатка: {client.note ?? '—'}</p>

          <h3>Останні записи</h3>
          {client.latestAppointments.length === 0 ? (
            <p>Історії записів ще немає.</p>
          ) : (
            <ul>
              {client.latestAppointments.map((item) => (
                <li key={item.id}>
                  {formatDateTime(item.startDate)} - {formatDateTime(item.endDate)} | {item.serviceName} |{' '}
                  {item.employeeName} | {item.statusName}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
