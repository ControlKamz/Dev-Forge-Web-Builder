import { useState, type FormEvent, type ReactNode } from 'react'
import { getToken, rememberPassword, setToken } from './auth'
import PasswordInput from './PasswordInput'
import './App.css'

export default function AuthGate({ children }: { children: ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getToken()))
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (loggedIn) return children

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const body = await response.json()
      if (!response.ok) {
        throw new Error(typeof body.detail === 'string'
          ? body.detail
          : 'Enter a valid email and a password of at least 8 characters.')
      }
      setToken(body.token)
      rememberPassword(password)
      setLoggedIn(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the server.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="create-modal" onSubmit={submit}>
        <div className="modal-heading">
          <h2>{mode === 'login' ? 'Log in to DEV FORGE' : 'Create your account'}</h2>
        </div>
        {error && <div className="alert error-alert" role="alert"><span>{error}</span></div>}
        <label className="field-label" htmlFor="email">Email</label>
        <input id="email" className="form-input" type="email" autoComplete="email" required
          value={email} onChange={(event) => setEmail(event.target.value)} />
        <label className="field-label" htmlFor="password">Password <span>8+ CHARACTERS</span></label>
        <PasswordInput id="password" minLength={8} maxLength={128} required
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password} onChange={(event) => setPassword(event.target.value)} />
        <div className="modal-actions">
          <button type="button" className="secondary-button"
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>
            {mode === 'login' ? 'Create an account' : 'I have an account'}
          </button>
          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Sign up'}
          </button>
        </div>
      </form>
    </div>
  )
}
