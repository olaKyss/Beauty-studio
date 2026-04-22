import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { createClient, getClientQuickView, updateClient, type CreateClientPayload } from './api'
import { formatUaPhoneInput, isCompleteUaPhone } from '../../utils/uaPhone'
import './clients.css'

type ClientCardMode = 'create' | 'edit'

interface ClientCardPageProps {
  mode: ClientCardMode
}

export function ClientCardPage({ mode }: ClientCardPageProps) {
  const navigate = useNavigate()
  const { id } = useParams()
  const [searchParams] = useSearchParams()

  const returnToSchedule = searchParams.get('returnToSchedule') === '1'
  const phonePrefill = searchParams.get('phone') ?? ''

  const editId = mode === 'edit' ? Number(id) : null

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [birthDate, setBirthDate] = useState<string>('') // yyyy-MM-dd
  const [note, setNote] = useState('')

  useEffect(() => {
    if (mode !== 'create') {
      return
    }
    setPhone(formatUaPhoneInput(phonePrefill))
    setError(null)
  }, [mode, phonePrefill])

  useEffect(() => {
    if (mode !== 'edit') {
      return
    }

    if (!editId || Number.isNaN(editId)) {
      navigate('/clients', { replace: true })
      return
    }

    const load = async (): Promise<void> => {
      setLoading(true)
      setError(null)
      try {
        const client = await getClientQuickView(editId)
        setFirstName(client.firstName ?? '')
        setLastName(client.lastName ?? '')
        setPhone(formatUaPhoneInput(client.phone ?? ''))
        setBirthDate(client.birthDate ?? '')
        setNote(client.note ?? '')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Не вдалося завантажити клієнта.')
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [editId, mode, navigate])

  const close = (): void => {
    if (returnToSchedule) {
      navigate('/schedule')
      return
    }
    if (mode === 'edit' && editId) {
      navigate(`/clients/${editId}`)
      return
    }
    navigate('/clients')
  }

  const submit = async (): Promise<void> => {
    setError(null)

    const normalizedFirstName = firstName.trim()
    const normalizedLastName = lastName.trim()
    const normalizedPhone = formatUaPhoneInput(phone)

    if (!normalizedFirstName || !normalizedLastName) {
      setError('Вкажіть ім’я та прізвище.')
      return
    }

    if (!normalizedPhone || !isCompleteUaPhone(normalizedPhone)) {
      setError('Телефон має бути у форматі +380 та 9 цифр.')
      return
    }

    const payload: CreateClientPayload = {
      firstName: normalizedFirstName,
      lastName: normalizedLastName,
      phone: normalizedPhone,
      birthDate: birthDate ? birthDate : null,
      note: note ? note : null,
    }

    setSaving(true)
    try {
      if (mode === 'create') {
        const created = await createClient(payload)
        if (returnToSchedule) {
          navigate(`/schedule?createdClientId=${created.id}`)
        } else {
          navigate(`/clients/${created.id}`, { replace: true })
        }
        return
      }

      if (mode === 'edit' && editId) {
        await updateClient(editId, payload)
        navigate(`/clients/${editId}`, { replace: true })
        return
      }

      setError('Невірний режим редагування.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося зберегти клієнта.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="admin-content clients-page clients-card-page">
      <div className="clients-card-page__shell">
        <div className="clients-card-page__panel">
          <header className="clients-card-page__head">
            <div>
              <h2 className="clients-card-page__title">
                {mode === 'create' ? 'Новий клієнт' : 'Картка клієнта'}
              </h2>
              <p className="clients-card-page__subtitle">
                {mode === 'create'
                  ? 'Заповніть контактні дані нового клієнта'
                  : 'Редагування профілю та контактів'}
              </p>
            </div>
            <button type="button" className="clients-card-page__back" onClick={close}>
              Назад
            </button>
          </header>

          {error ? <div className="clients-card-page__alert">{error}</div> : null}
          {loading ? <div className="clients-card-page__loading">Завантаження…</div> : null}

          <form
            className="clients-card-form"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
            aria-busy={loading || saving}
          >
            <div className="clients-card-form__grid">
              <label>
                Ім’я
                <input value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
              </label>

              <label>
                Прізвище
                <input value={lastName} onChange={(e) => setLastName(e.target.value)} required />
              </label>

              <label>
                Телефон
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="+380 XX XXX XX XX"
                  value={phone}
                  onChange={(e) => setPhone(formatUaPhoneInput(e.target.value))}
                  required
                />
              </label>

              <label>
                Дата народження
                <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
              </label>

              <label className="clients-card-form__full">
                Примітки
                <textarea value={note} rows={4} onChange={(e) => setNote(e.target.value)} />
              </label>
            </div>

            <div className="clients-card-form__footer">
              <button type="button" className="clients-card-form__btn clients-card-form__btn--ghost" onClick={close} disabled={saving}>
                Скасувати
              </button>
              <button type="submit" className="clients-card-form__btn clients-card-form__btn--primary" disabled={saving}>
                {saving ? 'Збереження…' : 'Зберегти'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  )
}

