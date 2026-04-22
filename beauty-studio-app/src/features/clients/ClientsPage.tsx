import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listClients, type ClientListItem } from './api'
import { formatUaPhoneInput } from '../../utils/uaPhone'
import './clients.css'

function formatLastAppointment(iso: string | null, serviceName: string | null): string {
  if (!iso) {
    return '—'
  }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    return '—'
  }
  const when = d.toLocaleString('uk-UA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  return serviceName ? `${when} · ${serviceName}` : when
}

export function ClientsPage() {
  const navigate = useNavigate()

  const [items, setItems] = useState<ClientListItem[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const list = await listClients(search.trim() || undefined)
      setItems(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Помилка завантаження клієнтів.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section className="admin-content clients-page">
      <header className="admin-content__topbar">
        <h2>База клієнтів</h2>
        <button type="button" className="clients-page__add" onClick={() => navigate('/clients/new')}>
          + Додати клієнта
        </button>
      </header>

      <div className="clients-page__toolbar">
        <input
          type="search"
          className="clients-page__search"
          placeholder="Пошук за ім’ям, прізвищем або телефоном…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className="clients-page__find" onClick={() => void load()}>
          Знайти
        </button>
      </div>

      {error ? <div className="page-error">{error}</div> : null}
      {loading ? <div className="page-loading">Завантаження...</div> : null}

      {!loading ? (
        <div className="clients-table-wrap">
          <table className="clients-table">
            <thead>
              <tr>
                <th>Клієнт</th>
                <th>Телефон</th>
                <th>Дата народження</th>
                <th>Останній запис</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <button type="button" className="clients-table__name" onClick={() => navigate(`/clients/${row.id}`)}>
                      {row.firstName} {row.lastName}
                    </button>
                  </td>
                  <td>{row.phone ? formatUaPhoneInput(row.phone) : '—'}</td>
                  <td>{row.birthDate ?? '—'}</td>
                  <td className="clients-table__last-appt">
                    {formatLastAppointment(row.lastAppointmentStartDate, row.lastAppointmentServiceName)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 ? <p className="clients-page__empty">Нікого не знайдено.</p> : null}
        </div>
      ) : null}
    </section>
  )
}

