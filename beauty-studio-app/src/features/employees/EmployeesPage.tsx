import { useEffect, useState } from 'react'
import { Navigate, useOutletContext } from 'react-router-dom'
import type { AdminOutletContext } from '../../layout/adminOutletContext'
import {
  createEmployee,
  deleteEmployee,
  employeePhotoUrl,
  getEmployees,
  updateEmployee,
  uploadEmployeePhoto,
  type EmployeeListItem,
} from './api'
import '../admin-day-schedule/adminDaySchedule.css'
import './employees.css'
import { formatUaPhoneInput, isCompleteUaPhone } from '../../utils/uaPhone'

export function EmployeesPage() {
  const { session } = useOutletContext<AdminOutletContext>()
  const [items, setItems] = useState<EmployeeListItem[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<EmployeeListItem | null>(null)

  const [formFirstName, setFormFirstName] = useState('')
  const [formLastName, setFormLastName] = useState('')
  const [formPhone, setFormPhone] = useState('')
  const [formWorkEmail, setFormWorkEmail] = useState('')
  const [formJobTitle, setFormJobTitle] = useState('')
  const [formStaffKind, setFormStaffKind] = useState<'SalonAdmin' | 'Master'>('Master')
  const [formBookable, setFormBookable] = useState(true)
  const [formCreateLogin, setFormCreateLogin] = useState(false)
  const [formLoginEmail, setFormLoginEmail] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const canManage =
    session.user.role === 'Owner' || session.user.staffKind === 'SalonAdmin'

  const load = async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const list = await getEmployees(search.trim() || undefined)
      setItems(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Помилка завантаження')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!canManage) {
      return
    }
    void load()
  }, [canManage])

  if (!canManage) {
    return <Navigate to="/schedule" replace />
  }

  const openCreate = (): void => {
    setModalError(null)
    setEditing(null)
    setFormFirstName('')
    setFormLastName('')
    setFormPhone('')
    setFormWorkEmail('')
    setFormJobTitle('')
    setFormStaffKind('Master')
    setFormBookable(true)
    setFormCreateLogin(false)
    setFormLoginEmail('')
    setFormPassword('')
    setModal('create')
  }

  const openEdit = (row: EmployeeListItem): void => {
    setModalError(null)
    setEditing(row)
    setFormFirstName(row.firstName)
    setFormLastName(row.lastName)
    setFormPhone(row.phone ? formatUaPhoneInput(row.phone) : '')
    setFormWorkEmail(row.workEmail ?? '')
    setFormJobTitle(row.jobTitle)
    setFormStaffKind(row.staffKind === 'SalonAdmin' ? 'SalonAdmin' : 'Master')
    setFormBookable(row.isBookable)
    setModal('edit')
  }

  const closeModal = (): void => {
    setModal(null)
    setEditing(null)
    setModalError(null)
  }

  const submit = async (): Promise<void> => {
    setModalError(null)
    setError(null)
    if (!formFirstName.trim() || !formLastName.trim()) {
      setModalError('Вкажіть ім’я та прізвище.')
      return
    }
    if (!formJobTitle.trim()) {
      setModalError('Вкажіть посаду (наприклад: майстер манікюру, бровист).')
      return
    }
    const phoneFormatted = formatUaPhoneInput(formPhone)
    const phoneHasDigits = /\d/.test(formPhone)
    if (phoneHasDigits && !isCompleteUaPhone(phoneFormatted)) {
      setModalError('Телефон має бути у форматі +380 та 9 цифр або залиште поле порожнім.')
      return
    }
    const phonePayload = phoneHasDigits ? phoneFormatted : null

    if (modal === 'create' && formStaffKind === 'SalonAdmin') {
      if (!formCreateLogin) {
        setModalError('Для адміністратора салону потрібен вхід у систему. Увімкніть «Створити логін» і задайте email та пароль.')
        return
      }
      if (!formLoginEmail.trim()) {
        setModalError('Вкажіть email для входу адміністратора.')
        return
      }
      if (!formPassword || formPassword.length < 8) {
        setModalError('Пароль для входу — мінімум 8 символів.')
        return
      }
    }
    setSaving(true)
    try {
      if (modal === 'create') {
        await createEmployee({
          firstName: formFirstName,
          lastName: formLastName,
          phone: phonePayload,
          workEmail: formWorkEmail || null,
          jobTitle: formJobTitle.trim(),
          staffKind: formStaffKind,
          isBookable: formBookable,
          createLogin: formCreateLogin,
          email: formCreateLogin ? formLoginEmail : undefined,
          password: formCreateLogin ? formPassword : undefined,
        })
      } else if (modal === 'edit' && editing) {
        await updateEmployee(editing.id, {
          firstName: formFirstName,
          lastName: formLastName,
          phone: phonePayload,
          workEmail: formWorkEmail || null,
          jobTitle: formJobTitle.trim(),
          staffKind: formStaffKind,
          isBookable: formBookable,
        })
      }
      closeModal()
      await load()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Не вдалося зберегти'
      setModalError(msg)
      setError(msg)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (row: EmployeeListItem): Promise<void> => {
    if (!window.confirm(`Видалити ${row.firstName} ${row.lastName}?`)) {
      return
    }
    try {
      await deleteEmployee(row.id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося видалити')
    }
  }

  const handlePhoto = async (
    row: EmployeeListItem,
    file: File | null,
    fileInput: HTMLInputElement | null,
  ): Promise<void> => {
    if (!file) {
      return
    }
    try {
      await uploadEmployeePhoto(row.id, file)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Фото не завантажено')
    } finally {
      if (fileInput) {
        fileInput.value = ''
      }
    }
  }

  return (
    <section className="admin-content employees-page">
      <header className="admin-content__topbar">
        <h2>Співробітники</h2>
        <button type="button" className="employees-page__add" onClick={openCreate}>
          + Додати співробітника
        </button>
      </header>

      <div className="employees-page__toolbar">
        <input
          type="search"
          className="employees-page__search"
          placeholder="Пошук за ім’ям, посадою, телефоном, email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className="employees-page__find" onClick={() => void load()}>
          Знайти
        </button>
      </div>

      {error ? <div className="page-error">{error}</div> : null}
      {loading ? <div className="page-loading">Завантаження...</div> : null}

      {!loading ? (
        <div className="employees-table-wrap">
          <table className="employees-table">
            <thead>
              <tr>
                <th>Фото</th>
                <th>ПІБ</th>
                <th>Посада</th>
                <th>Роль</th>
                <th>Запис</th>
                <th>Контакти</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="employees-table__photo-cell">
                      {employeePhotoUrl(row.photoUrl) ? (
                        <img src={employeePhotoUrl(row.photoUrl)!} alt="" className="employees-table__thumb" />
                      ) : (
                        <div className="employees-table__thumb employees-table__thumb--empty">
                          {row.firstName.slice(0, 1)}
                          {row.lastName.slice(0, 1)}
                        </div>
                      )}
                      <label className="employees-table__photo-btn">
                        Фото
                        <input
                          type="file"
                          accept="image/*"
                          className="employees-table__photo-input"
                          onChange={(e) => void handlePhoto(row, e.target.files?.[0] ?? null, e.target)}
                        />
                      </label>
                    </div>
                  </td>
                  <td>
                    <button type="button" className="employees-table__name" onClick={() => openEdit(row)}>
                      {row.firstName} {row.lastName}
                    </button>
                  </td>
                  <td>{row.jobTitle}</td>
                  <td>{row.staffKind === 'SalonAdmin' ? 'Адмін' : 'Майстер'}</td>
                  <td>{row.isBookable ? 'Так' : 'Ні'}</td>
                  <td className="employees-table__contacts">
                    <div>{row.phone ? formatUaPhoneInput(row.phone) : '—'}</div>
                    <div>{row.workEmail ?? row.loginEmail ?? '—'}</div>
                  </td>
                  <td>
                    <button type="button" className="employees-table__danger" onClick={() => void handleDelete(row)}>
                      Видалити
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 ? <p className="employees-page__empty">Нікого не знайдено.</p> : null}
        </div>
      ) : null}

      {modal ? (
        <div className="modal-backdrop" role="presentation" onClick={closeModal}>
          <div
            className="modal employees-modal"
            role="dialog"
            aria-modal
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal__header">
              <h2>{modal === 'create' ? 'Новий співробітник' : 'Редагування'}</h2>
              <button type="button" className="modal__close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            {modalError ? <div className="employees-modal__error">{modalError}</div> : null}
            <form
              className="employees-modal__form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
            <div className="modal__grid">
              <label>
                Ім’я
                <input value={formFirstName} onChange={(e) => setFormFirstName(e.target.value)} required />
              </label>
              <label>
                Прізвище
                <input value={formLastName} onChange={(e) => setFormLastName(e.target.value)} required />
              </label>
              <label>
                Телефон
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="+380 XX XXX XX XX"
                  value={formPhone}
                  onChange={(e) => setFormPhone(formatUaPhoneInput(e.target.value))}
                />
              </label>
              <label>
                Email (робочий)
                <input type="email" value={formWorkEmail} onChange={(e) => setFormWorkEmail(e.target.value)} />
              </label>
              <label>
                Посада (довільний текст)
                <input
                  value={formJobTitle}
                  onChange={(e) => setFormJobTitle(e.target.value)}
                  placeholder="Напр.: майстер бровист, масажист, манікюру…"
                  maxLength={200}
                  required
                />
              </label>
              <label>
                Роль у салоні
                <select
                  value={formStaffKind}
                  onChange={(e) => {
                    const v = e.target.value as 'SalonAdmin' | 'Master'
                    setFormStaffKind(v)
                    if (modal === 'create' && v === 'SalonAdmin') {
                      setFormCreateLogin(true)
                      setFormLoginEmail((prev) => prev.trim() || formWorkEmail.trim())
                    }
                  }}
                >
                  <option value="Master">Майстер</option>
                  <option value="SalonAdmin">Адміністратор салону</option>
                </select>
              </label>
              {modal === 'create' && formStaffKind === 'SalonAdmin' ? (
                <p className="employees-modal__hint">
                  Адміністратор заходить у ту саму адмінку, що й власник, але з меншими правами. Обовʼязково задайте email і
                  пароль у блоці нижче — це й буде логін на сторінці входу.
                </p>
              ) : null}
              <label className="employees-modal__checkbox">
                <input
                  type="checkbox"
                  checked={formBookable}
                  onChange={(e) => setFormBookable(e.target.checked)}
                />
                Доступний для запису
              </label>
            </div>
            {modal === 'create' ? (
              <div className="employees-modal__login">
                <label className="employees-modal__checkbox">
                  <input
                    type="checkbox"
                    checked={formCreateLogin}
                    onChange={(e) => {
                      const next = e.target.checked
                      if (!next && formStaffKind === 'SalonAdmin') {
                        setModalError('Для ролі «Адміністратор салону» логін обовʼязковий.')
                        return
                      }
                      setFormCreateLogin(next)
                      setModalError(null)
                    }}
                  />
                  Створити логін (email + пароль для входу в адмінку)
                </label>
                {formCreateLogin ? (
                  <div className="modal__grid">
                    <label>
                      Email для входу
                      <input
                        type="email"
                        value={formLoginEmail}
                        onChange={(e) => setFormLoginEmail(e.target.value)}
                        required={formCreateLogin}
                      />
                    </label>
                    <label>
                      Пароль
                      <input
                        type="password"
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                        minLength={8}
                        required={formCreateLogin}
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="modal__footer">
              <button type="button" className="modal__btn modal__btn--ghost" onClick={closeModal}>
                Скасувати
              </button>
              <button type="submit" className="modal__btn modal__btn--primary" disabled={saving}>
                {saving ? 'Збереження…' : 'Зберегти'}
              </button>
            </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  )
}
