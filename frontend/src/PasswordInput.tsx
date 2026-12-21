import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false)

  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <input {...props} className="form-input" type={visible ? 'text' : 'password'} />
      <button type="button" className="secondary-button" onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Hide password' : 'Show password'}>
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}
