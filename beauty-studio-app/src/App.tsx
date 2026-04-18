import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AdminDaySchedulePage } from './features/admin-day-schedule/AdminDaySchedulePage'
import { configureApiAuth } from './features/admin-day-schedule/api'
import { AuthPage } from './features/auth/AuthPage'
import { clearAuthSession, loadAuthSession, saveAuthSession } from './features/auth/authStorage'
import type { AuthSession } from './features/auth/types'
import { EmployeesPage } from './features/employees/EmployeesPage'
import { AdminShell } from './layout/AdminShell'
import { ClientsPage } from './features/clients/ClientsPage'
import { ClientCardPage } from './features/clients/ClientCardPage'
import { ClientProfilePage } from './features/clients/ClientProfilePage'
import { ServicesPage } from './features/services/ServicesPage'
import { WorkSchedulePage } from './features/work-schedule/WorkSchedulePage'
import { PublicBookingPage } from './features/public-booking/PublicBookingPage'

function App() {
  const [session, setSession] = useState<AuthSession | null>(() => loadAuthSession())

  configureApiAuth({
    getAccessToken: () => session?.accessToken ?? loadAuthSession()?.accessToken ?? null,
    onUnauthorized: () => {
      if (!session) {
        return
      }
      clearAuthSession()
      setSession(null)
    },
  })

  const handleAuthenticated = (nextSession: AuthSession): void => {
    saveAuthSession(nextSession)
    setSession(nextSession)
  }

  const handleLogout = (): void => {
    clearAuthSession()
    setSession(null)
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/book/:salonId/*" element={<PublicBookingPage />} />
        {session ? (
          <Route path="/" element={<AdminShell session={session} onLogout={handleLogout} />}>
            <Route index element={<Navigate to="/schedule" replace />} />
            <Route path="schedule" element={<AdminDaySchedulePage />} />
            <Route path="work-schedule" element={<WorkSchedulePage />} />
            <Route
              path="employees"
              element={
                session.user.role === 'Owner' ? <EmployeesPage /> : <Navigate to="/schedule" replace />
              }
            />
            <Route path="clients" element={<ClientsPage />} />
            <Route path="clients/new" element={<ClientCardPage mode="create" />} />
            <Route path="clients/:id" element={<ClientProfilePage />} />
            <Route path="clients/:id/edit" element={<ClientCardPage mode="edit" />} />
            <Route
              path="services"
              element={
                session.user.role === 'Owner' ? <ServicesPage /> : <Navigate to="/schedule" replace />
              }
            />
          </Route>
        ) : (
          <Route path="*" element={<AuthPage onAuthenticated={handleAuthenticated} />} />
        )}
      </Routes>
    </BrowserRouter>
  )
}

export default App
