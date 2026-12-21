import { readColours, readPage, setAddress, setColours, setText, setTitle } from './webEditing'

type Props = {
  html: string
  css: string
  onChange: (changes: { html?: string; css?: string }) => void
}

export default function WebEditor({ html, css, onChange }: Props) {
  const page = readPage(html)
  const colours = readColours(css)

  return (
    <aside className="editor-code-panel web-editor">
      <div className="editor-panel-top"><strong>WEB EDITOR</strong><span>Save project to keep</span></div>
      <div className="web-editor-body">
        <label className="field-label">Page title</label>
        <input className="form-input" aria-label="Page title" value={page.title}
          onChange={(event) => onChange({ html: setTitle(html, event.target.value) })} />

        {page.texts.map((item, index) => (
          <div key={index}>
            <label className="field-label">Text <span>{item.tag}</span></label>
            <textarea className="form-input" aria-label={`Text ${index + 1}`} rows={2} value={item.value}
              onChange={(event) => onChange({ html: setText(html, index, event.target.value) })} />
          </div>
        ))}

        {page.links.map((item, index) => (
          <div key={index}>
            <label className="field-label">{item.tag}</label>
            <input className="form-input" aria-label={`${item.tag} ${index + 1}`} value={item.value}
              onChange={(event) => onChange({ html: setAddress(html, index, event.target.value) })} />
          </div>
        ))}

        <label className="field-label">Background colour</label>
        <input type="color" aria-label="Background colour" value={colours.background}
          onChange={(event) => onChange({ css: setColours(css, event.target.value, colours.text) })} />
        <label className="field-label">Text colour</label>
        <input type="color" aria-label="Text colour" value={colours.text}
          onChange={(event) => onChange({ css: setColours(css, colours.background, event.target.value) })} />
      </div>
    </aside>
  )
}
