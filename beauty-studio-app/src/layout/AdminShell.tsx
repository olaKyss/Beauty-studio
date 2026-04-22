import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CalendarClock, CalendarDays, Scissors, UserCog, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import type { AuthSession } from '../features/auth/types'
import { getBookingMeta } from '../features/public-booking/api'
import { requestJson } from '../features/admin-day-schedule/api'
import type { AdminOutletContext } from './adminOutletContext'
import './adminShell.css'

interface AdminShellProps {
  session: AuthSession
  onLogout: () => void
}

function isSalonOwner(session: AuthSession): boolean {
  return session.user.role === 'Owner'
}

function isSalonAdminStaff(session: AuthSession): boolean {
  return session.user.role === 'Employee' && session.user.staffKind === 'SalonAdmin'
}

function adminRoleLabel(session: AuthSession): string {
  if (isSalonOwner(session)) {
    return 'Власник'
  }
  if (isSalonAdminStaff(session)) {
    return 'Адміністратор салону'
  }
  return 'Адміністратор'
}

export function AdminShell({ session, onLogout }: AdminShellProps) {
  const userDisplayName = `${session.user.firstName} ${session.user.lastName}`.trim()
  const canManageDirectory = isSalonOwner(session)
  const canEditSalonName = isSalonOwner(session)

  const [salonName, setSalonName] = useState<string>('Салон')
  const [isEditingSalonName, setIsEditingSalonName] = useState(false)
  const [salonNameDraft, setSalonNameDraft] = useState('')
  const [salonNameError, setSalonNameError] = useState<string | null>(null)
  const salonNameInputRef = useRef<HTMLInputElement | null>(null)

  const publicBookingUrl = useMemo(
    () => `${window.location.origin}/book/${session.user.salonId}`,
    [session.user.salonId],
  )
  const [bookingLinkCopied, setBookingLinkCopied] = useState(false)
  const copyPublicBookingLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(publicBookingUrl)
      setBookingLinkCopied(true)
      window.setTimeout(() => setBookingLinkCopied(false), 2000)
    } catch {
      setBookingLinkCopied(false)
    }
  }, [publicBookingUrl])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const { name } = await getBookingMeta(session.user.salonId)
        if (!cancelled && name?.trim()) {
          setSalonName(name.trim())
        }
      } catch {
        // ignore, keep fallback
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [session.user.salonId])

  useEffect(() => {
    if (!isEditingSalonName) {
      return
    }
    salonNameInputRef.current?.focus()
    salonNameInputRef.current?.select()
  }, [isEditingSalonName])

  const startEditSalonName = () => {
    if (!canEditSalonName) {
      return
    }
    setSalonNameError(null)
    setSalonNameDraft(salonName)
    setIsEditingSalonName(true)
  }

  const saveSalonName = async () => {
    if (!canEditSalonName) {
      setIsEditingSalonName(false)
      return
    }

    const next = salonNameDraft.trim()
    if (!next) {
      setSalonNameError('Вкажіть назву салону.')
      return
    }

    try {
      const res = await requestJson<{ name: string }>('/api/admin/salon', {
        method: 'PUT',
        body: JSON.stringify({ name: next }),
      })
      setSalonName(res.name.trim() || next)
      setIsEditingSalonName(false)
      setSalonNameError(null)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Не вдалося зберегти назву салону.'
      setSalonNameError(msg)
    }
  }

  return (
    <main className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-sidebar__body">
          <div className="admin-sidebar__brand">
            {isEditingSalonName ? (
              <div className="admin-sidebar__brand-edit">
                <input
                  ref={salonNameInputRef}
                  className="admin-sidebar__brand-input"
                  value={salonNameDraft}
                  onChange={(e) => setSalonNameDraft(e.target.value)}
                  onBlur={() => void saveSalonName()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void saveSalonName()
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      setIsEditingSalonName(false)
                      setSalonNameError(null)
                    }
                  }}
                  aria-label="Назва салону"
                />
                {salonNameError ? <div className="admin-sidebar__brand-error">{salonNameError}</div> : null}
              </div>
            ) : (
              <button
                type="button"
                className={`admin-sidebar__brand-name${canEditSalonName ? ' is-editable' : ''}`}
                onClick={startEditSalonName}
                title={canEditSalonName ? 'Натисніть, щоб змінити назву салону' : salonName}
              >
                {salonName}
              </button>
            )}
          </div>

          <nav className="admin-sidebar__menu">
            <NavLink
              to="/schedule"
              className={({ isActive }) => `admin-sidebar__menu-item${isActive ? ' is-active' : ''}`}
            >
              <CalendarDays className="admin-sidebar__menu-icon" aria-hidden />
              Календар
            </NavLink>
            <NavLink
              to="/work-schedule"
              className={({ isActive }) => `admin-sidebar__menu-item${isActive ? ' is-active' : ''}`}
            >
              <CalendarClock className="admin-sidebar__menu-icon" aria-hidden />
              Графік роботи
            </NavLink>
            <NavLink
              to="/clients"
              className={({ isActive }) => `admin-sidebar__menu-item${isActive ? ' is-active' : ''}`}
            >
              <Users className="admin-sidebar__menu-icon" aria-hidden />
              Клієнти
            </NavLink>
            {canManageDirectory ? (
              <NavLink
                to="/employees"
                className={({ isActive }) => `admin-sidebar__menu-item${isActive ? ' is-active' : ''}`}
              >
                <UserCog className="admin-sidebar__menu-icon" aria-hidden />
                Співробітники
              </NavLink>
            ) : null}

            {canManageDirectory ? (
              <NavLink
                to="/services"
                className={({ isActive }) => `admin-sidebar__menu-item${isActive ? ' is-active' : ''}`}
              >
                <Scissors className="admin-sidebar__menu-icon" aria-hidden />
                Послуги
              </NavLink>
            ) : null}
          </nav>

          {canManageDirectory ? (
            <div className="admin-sidebar__public-booking">
              <span className="admin-sidebar__public-booking-label">Онлайн-запис для клієнтів</span>
              <a
                className="admin-sidebar__public-booking-open"
                href={publicBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Відкрити в новій вкладці
              </a>
              <button type="button" className="admin-sidebar__public-booking-copy" onClick={copyPublicBookingLink}>
                {bookingLinkCopied ? 'Посилання скопійовано' : 'Скопіювати посилання'}
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-main__bar">
          <div className="admin-main__bar-spacer" />
          <div className="admin-main__account">
            <div className="admin-main__bar-meta">
              <span className="admin-main__name">{userDisplayName || 'Користувач'}</span>
              <span className="admin-main__role">{adminRoleLabel(session)}</span>
            </div>
            <button type="button" className="admin-main__logout" onClick={onLogout}>
              Вийти
            </button>
          </div>
        </header>
        <div className="admin-main__body">
          <Outlet
            context={
              {
                session,
                onLogout,
                userDisplayName,
              } satisfies AdminOutletContext
            }
          />
        </div>
      </div>
    </main>
  )
}
