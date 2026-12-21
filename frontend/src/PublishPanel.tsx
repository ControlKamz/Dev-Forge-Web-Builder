import { useState } from 'react'
import { getToken, logout } from './auth'

type DnsRecord = { name: string; value: string }

async function post(path: string, body?: object) {
  const response = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 401) logout()
  const data = await response.json()
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Enter a valid domain name.')
  }
  return data
}

export default function PublishPanel({ projectId }: { projectId: string }) {
  const [needsDomain, setNeedsDomain] = useState(false)
  const [domain, setDomain] = useState('')
  const [record, setRecord] = useState<DnsRecord | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Something went wrong.'
      if (text.includes('verify your domain')) setNeedsDomain(true)
      setMessage(text)
    } finally {
      setBusy(false)
    }
  }

  const publish = () => run(async () => {
    const data = await post(`/publishing/${projectId}/publish`)
    setNeedsDomain(false)
    setMessage(`Marked ready to publish on ${data.domain}. It is not online yet: hosting is not connected.`)
  })

  const getRecord = () => run(async () => {
    const data = await post(`/domains/${projectId}/request`, { domain })
    setRecord({
      name: data.record_name ?? `_devforge.${data.domain}`,
      value: data.record_value ?? `devforge-verification=${data.verification_token}`,
    })
  })

  const verify = () => run(async () => {
    await post(`/domains/${projectId}/verify`)
    setNeedsDomain(false)
    setRecord(null)
    setMessage('Domain verified. Press Publish again.')
  })

  return (
    <div className="settings-panel" style={{ margin: '0 0 16px' }}>
      <button type="button" className="primary-button" onClick={() => void publish()} disabled={busy}>
        {busy ? 'Please wait...' : 'Publish'}
      </button>
      {message && <p className="page-subtitle" role="status">{message}</p>}
      {needsDomain && (
        <>
          <label className="field-label" htmlFor="domain">Your domain</label>
          <input id="domain" className="form-input" placeholder="example.com" maxLength={253}
            value={domain} onChange={(event) => { setDomain(event.target.value); setRecord(null) }} />
          {record && (
            <p className="page-subtitle">
              Add this DNS TXT record where you bought the domain.<br />
              Name: <code>{record.name}</code><br />
              Value: <code>{record.value}</code>
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => void getRecord()}
              disabled={busy || domain.trim().length < 3}>Get DNS record</button>
            <button type="button" className="secondary-button" onClick={() => void verify()}
              disabled={busy || !record}>Verify domain</button>
          </div>
        </>
      )}
    </div>
  )
}
