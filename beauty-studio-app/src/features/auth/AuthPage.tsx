import { useMemo, useState } from 'react'
import { loginOwner, registerOwner } from './api'
import type { AuthSession } from './types'
import './auth.css'

type AuthStep = 'chooser' | 'register' | 'login'

interface AuthPageProps {
  onAuthenticated: (session: AuthSession) => void
}

interface RegisterFormState {
  firstName: string
  lastName: string
  email: string
  password: string
  salonName: string
}

interface LoginFormState {
  email: string
  password: string
}

function canAccessAdminPanel(user: { role: string; staffKind: string | null }): boolean {
  return (
    user.role === 'Owner' || (user.role === 'Employee' && user.staffKind === 'SalonAdmin')
  )
}

const DEFAULT_REGISTER_STATE: RegisterFormState = {
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  salonName: '',
}

const DEFAULT_LOGIN_STATE: LoginFormState = {
  email: '',
  password: '',
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [step, setStep] = useState<AuthStep>('chooser')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [registerForm, setRegisterForm] = useState<RegisterFormState>(DEFAULT_REGISTER_STATE)
  const [loginForm, setLoginForm] = useState<LoginFormState>(DEFAULT_LOGIN_STATE)

  const title = useMemo(() => {
    if (step === 'register') {
      return 'Реєстрація власника та салону'
    }
    if (step === 'login') {
      return 'Вхід у адмінку салону'
    }
    return 'Салон: старт'
  }, [step])

  const subtitle = useMemo(() => {
    if (step === 'login') {
      return 'Введіть email і пароль облікового запису. Для власника це дані з реєстрації салону. Для адміністратора салону їх створює власник: «Співробітники» → «Додати співробітника» → роль «Адміністратор салону» → увімкнути «Створити логін» і вказати email та пароль.'
    }
    if (step === 'register') {
      return 'Створюється обліковий запис власника та салон. Пізніше ви зможете додати адміністратора салону з окремим логіном у розділі «Співробітники».'
    }
    return 'Реєстрація салону — для власника. Увійти в адмінку можуть власник або співробітник з роллю адміністратора (окремий email і пароль).'
  }, [step])

  const submitRegister = async (): Promise<void> => {
    setError(null)
    setIsSubmitting(true)

    try {
      await registerOwner(registerForm)
      const session = await loginOwner(registerForm.email, registerForm.password)
      if (!canAccessAdminPanel(session.user)) {
        throw new Error('Увійти в адмінку може тільки власник.')
      }
      onAuthenticated(session)
    } catch (registerError) {
      const message = registerError instanceof Error ? registerError.message : 'Не вдалося завершити реєстрацію.'
      setError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const submitLogin = async (): Promise<void> => {
    setError(null)
    setIsSubmitting(true)

    try {
      const session = await loginOwner(loginForm.email, loginForm.password)
      if (!canAccessAdminPanel(session.user)) {
        throw new Error('Немає доступу до адмінки. Увійти можуть власник або адміністратор салону.')
      }
      onAuthenticated(session)
    } catch (loginError) {
      const message = loginError instanceof Error ? loginError.message : 'Не вдалося увійти.'
      setError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>{title}</h1>
        <p className="auth-card__subtitle">{subtitle}</p>

        {step === 'chooser' ? (
          <div className="auth-card__actions">
            <button type="button" onClick={() => setStep('register')}>
              Зареєструватись
            </button>
            <button type="button" onClick={() => setStep('login')}>
              Увійти
            </button>
          </div>
        ) : null}

        {step === 'register' ? (
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault()
              void submitRegister()
            }}
          >
            <label>
              Ім'я
              <input
                value={registerForm.firstName}
                onChange={(event) => setRegisterForm((prev) => ({ ...prev, firstName: event.target.value }))}
                required
              />
            </label>
            <label>
              Прізвище
              <input
                value={registerForm.lastName}
                onChange={(event) => setRegisterForm((prev) => ({ ...prev, lastName: event.target.value }))}
                required
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={registerForm.email}
                onChange={(event) => setRegisterForm((prev) => ({ ...prev, email: event.target.value }))}
                required
              />
            </label>
            <label>
              Пароль
              <input
                type="password"
                minLength={8}
                value={registerForm.password}
                onChange={(event) => setRegisterForm((prev) => ({ ...prev, password: event.target.value }))}
                required
              />
            </label>
            <label>
              Назва салону
              <input
                value={registerForm.salonName}
                onChange={(event) => setRegisterForm((prev) => ({ ...prev, salonName: event.target.value }))}
                required
              />
            </label>

            <div className="auth-form__buttons">
              <button type="button" className="ghost" onClick={() => setStep('chooser')}>
                Назад
              </button>
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Збереження...' : 'Створити салон'}
              </button>
            </div>
          </form>
        ) : null}

        {step === 'login' ? (
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault()
              void submitLogin()
            }}
          >
            <label>
              Email
              <input
                type="email"
                value={loginForm.email}
                onChange={(event) => setLoginForm((prev) => ({ ...prev, email: event.target.value }))}
                required
              />
            </label>
            <label>
              Пароль
              <input
                type="password"
                value={loginForm.password}
                onChange={(event) => setLoginForm((prev) => ({ ...prev, password: event.target.value }))}
                required
              />
            </label>

            <div className="auth-form__buttons">
              <button type="button" className="ghost" onClick={() => setStep('chooser')}>
                Назад
              </button>
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Вхід...' : 'Увійти'}
              </button>
            </div>
          </form>
        ) : null}

        {error ? <p className="auth-card__error">{error}</p> : null}
      </section>
    </main>
  )
}
