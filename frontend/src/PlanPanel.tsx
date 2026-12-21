import { useEffect, useState, type FormEvent } from 'react'
import { getToken, logout } from './auth'

type Plan = { price_gbp: number; websites: number }

async function call(path: string, body?: object) {
  const response = await fetch(`/api/plans${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 401) logout()
  const data = await response.json()
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Something went wrong.')
  }
  return data
}

export default function PlanPanel() {
  const [plans, setPlans] = useState<Record<string, Plan>>({})
  const [left, setLeft] = useState(0)
  const [selected, setSelected] = useState('starter')
  const [coupon, setCoupon] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    call('')
      .then((data) => { setPlans(data.plans); setLeft(data.websites_left) })
      .catch(() => setMessage('Could not load plans.'))
  }, [])

  async function redeem(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    try {
      const data = await call('/redeem', { plan: selected, coupon })
      setLeft(data.websites_left)
      setCoupon('')
      setMessage('Plan added. You paid £0.')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong.')
    }
  }

  return (
    <form className="settings-panel" onSubmit={redeem}>
      <div className="settings-heading"><div><h3>Website plan</h3><p>New plans stack on your current one. Websites left: {left}</p></div></div>
      {Object.entries(plans).map(([id, plan]) => (
        <label className="settings-row" key={id}>
          <span>£{plan.price_gbp} for {plan.websites} websites</span>
          <input type="radio" name="plan" checked={selected === id} onChange={() => setSelected(id)} />
        </label>
      ))}
      <label className="field-label" htmlFor="coupon">Coupon code</label>
      <input id="coupon" className="form-input" maxLength={100} autoComplete="off"
        value={coupon} onChange={(event) => setCoupon(event.target.value)} />
      {message && <p className="page-subtitle" role="status">{message}</p>}
      <div className="modal-actions">
        <button type="submit" className="primary-button">Add plan</button>
      </div>
    </form>
  )
}
