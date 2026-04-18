import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listClients, type ClientListItem } from './api'
import './clients.css'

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
                <th />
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
                  <td>{row.phone ?? '—'}</td>
                  <td>{row.birthDate ?? '—'}</td>
                  <td>
                    <button type="button" className="clients-table__open" onClick={() => navigate(`/clients/${row.id}`)}>
                      Картка
                    </button>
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

