import { useEffect, useState, type FormEvent } from 'react'
import { getPassword, getToken, logout, rememberPassword, setToken } from './auth'
import PasswordInput from './PasswordInput'

async function call(path: string, body?: object) {
  const response = await fetch(`/api/auth/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 401) logout()
  const data = await response.json()
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Passwords need 8 to 128 characters.')
  }
  return data
}

export default function AccountPanel() {
  const [email, setEmail] = useState('')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    call('me').then((user) => setEmail(user.email)).catch(() => setMessage('Could not load your account.'))
  }, [])

  async function run(action: () => Promise<string>) {
    setMessage('')
    try {
      setMessage(await action())
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong.')
    }
  }

  const check = () => run(async () => {
    await call('check-password', { password: current })
    return 'That password is correct.'
  })

  const change = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const data = await call('change-password', { password: current, new_password: next })
      setToken(data.token)
      rememberPassword(next)
      setCurrent('')
      setNext('')
      return 'Password changed.'
    })
  }

  return (
    <form className="settings-panel" onSubmit={change}>
      <div className="settings-heading"><div><h3>Account</h3><p>Signed in as {email}</p></div></div>
      <label className="field-label" htmlFor="my-password">Your password</label>
      {getPassword()
        ? <PasswordInput id="my-password" autoComplete="off" readOnly value={getPassword()} />
        : <p className="page-subtitle">To view it, log out and log in again.</p>}
      <label className="field-label" htmlFor="current-password">Current password</label>
      <PasswordInput id="current-password" autoComplete="current-password" required
        value={current} onChange={(event) => setCurrent(event.target.value)} />
      <label className="field-label" htmlFor="new-password">New password</label>
      <PasswordInput id="new-password" autoComplete="new-password" required minLength={8} maxLength={128}
        value={next} onChange={(event) => setNext(event.target.value)} />
      {message && <p className="page-subtitle" role="status">{message}</p>}
      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={() => void check()} disabled={!current}>Check password</button>
        <button type="submit" className="primary-button">Change password</button>
        <button type="button" className="secondary-button" onClick={logout}>Log out</button>
      </div>
    </form>
  )
}
