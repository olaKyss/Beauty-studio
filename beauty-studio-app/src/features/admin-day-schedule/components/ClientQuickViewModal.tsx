import { useMemo } from 'react'
import type { ClientQuickView } from '../types'
import { formatUaPhoneInput } from '../../../utils/uaPhone'

interface ClientQuickViewModalProps {
  client: ClientQuickView | null
  isLoading: boolean
  error: string | null
  onClose: () => void
  onEdit?: () => void
  /** Поверх іншої модалки (наприклад, запису) */
  stacked?: boolean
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

function formatMoney(value: number): string {
  return `${value.toFixed(2)}₴`
}

export function ClientQuickViewModal({
  client,
  isLoading,
  error,
  onClose,
  onEdit,
  stacked,
}: ClientQuickViewModalProps) {
  const historyItems = useMemo(() => {
    if (!client) {
      return []
    }

    return [...client.latestAppointments]
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .map((item) => ({
        rowKey: `a-${item.id}`,
        title: item.serviceName,
        subtitle: `${formatDateTime(item.startDate)} · ${item.employeeName}`,
        amount: item.totalAmount,
        isCancelledAppointment: item.statusName === 'Скасовано',
      }))
  }, [client])

  return (
    <div className={`modal-backdrop${stacked ? ' modal-backdrop--stacked' : ''}`}>
      <section className="modal modal--client">
        <header className="modal__header">
          <div>
            <h2>Картка клієнта</h2>
            <p>Профіль та історія</p>
          </div>
          <button type="button" onClick={onClose} className="modal__close-btn" aria-label="Закрити">
            ×
          </button>
        </header>

        {isLoading ? <div className="client-quick-view__state">Завантаження картки клієнта...</div> : null}
        {error ? <div className="client-quick-view__state client-quick-view__state--error">{error}</div> : null}

        <div className="client-quick-view">
          <aside className="client-quick-view__profile">
            <div className="client-avatar" aria-hidden>
              {client?.firstName?.charAt(0) ?? 'C'}
            </div>
            <h3>
              {client?.firstName ?? '—'} {client?.lastName ?? ''}
            </h3>
            <div className="client-quick-view__chips">
              {(client?.tags ?? []).map((tag) => (
                <span key={tag.id}>{tag.name}</span>
              ))}
            </div>
            <button type="button" className="client-quick-view__edit-btn" onClick={onEdit} disabled={!onEdit}>
              Редагувати
            </button>
            <dl>
              <div>
                <dt>Баланс</dt>
                <dd>{client ? formatMoney(client.balance) : '—'}</dd>
              </div>
              <div>
                <dt>Телефон</dt>
                <dd>{client?.phone ? formatUaPhoneInput(client.phone) : '—'}</dd>
              </div>
              <div>
                <dt>День народження</dt>
                <dd>{client?.birthDate ?? '—'}</dd>
              </div>
              <div>
                <dt>Примітки</dt>
                <dd>{client?.note ?? '—'}</dd>
              </div>
            </dl>
          </aside>

          <section className="client-quick-view__history">
            <h3 className="client-quick-view__history-heading">Записи</h3>

            <div className="client-quick-view__kpi">
              <div>
                <strong>{client?.salesAggregates.appointmentsCount ?? 0}</strong>
                <span>Записів</span>
              </div>
              <div>
                <strong>{formatMoney(client?.salesAggregates.totalPaid ?? 0)}</strong>
                <span>Оплачено</span>
              </div>
              <div>
                <strong>{formatMoney(client?.salesAggregates.averageCheck ?? 0)}</strong>
                <span>Середній чек</span>
              </div>
            </div>

            {historyItems.length === 0 ? (
              <p>Історії записів ще немає.</p>
            ) : (
              <ul>
                {historyItems.map((item) => (
                  <li key={item.rowKey}>
                    <div className="client-quick-view__history-title-row">
                      <strong>{item.title}</strong>
                      {item.isCancelledAppointment ? (
                        <span className="client-quick-view__badge client-quick-view__badge--cancelled">Скасовано</span>
                      ) : null}
                    </div>
                    <span>{item.subtitle}</span>
                    <span>{formatMoney(item.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>
    </div>
  )
}
