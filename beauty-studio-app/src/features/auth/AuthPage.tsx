import { useMemo, useState } from 'react'
import { Scissors } from 'lucide-react'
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

  const isChooser = step === 'chooser'

  const cardTitle = useMemo(() => {
    if (step === 'register') {
      return 'Реєстрація'
    }
    if (step === 'login') {
      return 'Вхід'
    }
    return null
  }, [step])

  const asideTitle = useMemo(() => {
    if (step === 'register') {
      return 'Почніть роботу з власним кабінетом'
    }
    if (step === 'login') {
      return 'З поверненням у кабінет'
    }
    return 'Ласкаво просимо до BeautyStudio'
  }, [step])

  const subtitle = useMemo(() => {
    if (step === 'login') {
      return 'Увійти можуть власник або адміністратор салону.'
    }
    if (step === 'register') {
      return 'Тут з’являються ваш обліковий запис власника й салон у системі.'
    }
    return 'Ми створені, щоб зробити твій досвід у б’юті-сфері простим, швидким і комфортним.'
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
      <div className="auth-layout">
        <aside className="auth-aside" aria-labelledby="auth-aside-title">
          <h2 className="auth-aside__title" id="auth-aside-title">
            {asideTitle}
          </h2>
          <p className="auth-aside__subtitle">{subtitle}</p>
        </aside>

        <section className="auth-card" aria-labelledby="auth-card-heading">
          {isChooser ? (
            <>
              <div className="auth-brand" aria-label="BeautyStudio">
                <div className="auth-brand__logo" aria-hidden="true">
                  <Scissors className="auth-brand__icon" aria-hidden />
                </div>
                <div className="auth-brand__text">
                  <h1 className="auth-brand__name" id="auth-card-heading">
                    BeautyStudio
                  </h1>
                  <p className="auth-brand__tagline">Керуй салоном комфортно</p>
                </div>
              </div>
            </>
          ) : (
            <h1 id="auth-card-heading">{cardTitle}</h1>
          )}

        {isChooser ? (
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
      </div>
    </main>
  )
}
