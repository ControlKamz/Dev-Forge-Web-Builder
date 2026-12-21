import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Clock3,
  Code2,
  FolderOpen,
  Globe2,
  LayoutDashboard,
  Layers3,
  LoaderCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react'
import './App.css'
import PublishPanel from './PublishPanel'
import WebEditor from './WebEditor'
import PlanPanel from './PlanPanel'
import AccountPanel from './AccountPanel'
import { getToken, logout } from './auth'

type Project = {
  id: string
  name: string
  description: string
  created_at: string
  updated_at: string
}

type Template = {
  id: string
  name: string
  category: string
  description: string
  html: string
  css: string
  javascript: string
}

type EditorProject = Project & {
  html: string
  css: string
  javascript: string
}

type EditorTab = 'html' | 'css' | 'javascript'

type View = 'projects' | 'templates' | 'settings' | 'editor'

const API = '/api'

async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getToken()}`,
      ...options?.headers,
    },
  })

  if (response.status === 401) logout()

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      message = body.detail || message
    } catch {
      // Keep the HTTP status message.
    }
    throw new Error(message)
  }

  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

function formatDate(value: string) {
  if (!value) return 'Recently'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Recently'
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function App() {
  const [view, setView] = useState<View>('projects')
  const [projects, setProjects] = useState<Project[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [apiOnline, setApiOnline] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [projectName, setProjectName] = useState('')
  const [projectDescription, setProjectDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeProject, setActiveProject] = useState<EditorProject | null>(null)
  const [editorTab, setEditorTab] = useState<EditorTab>('html')
  const [saving, setSaving] = useState(false)
  const [previewKey, setPreviewKey] = useState(0)
  const [showCodeEditor, setShowCodeEditor] = useState(true)
  const [showWebEditor, setShowWebEditor] = useState(true)
  const [selectedTemplateId, setSelectedTemplateId] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [projectData, templateData] = await Promise.all([
        apiRequest<{ projects: Project[] }>('/projects'),
        apiRequest<{ templates: Template[] }>('/templates'),
      ])
      setProjects(projectData.projects)
      setTemplates(templateData.templates)
      setApiOnline(true)
    } catch (err) {
      setApiOnline(false)
      setError(err instanceof Error ? err.message : 'Could not connect to the API.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filteredProjects = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return projects
    return projects.filter((project) =>
      `${project.name} ${project.description}`.toLowerCase().includes(term),
    )
  }, [projects, search])

  const previewDocument = useMemo(() => {
    if (!activeProject) return ''
    const safeJs = activeProject.javascript.replace(/<\/script/gi, '<\\/script')
    const styleTag = `<style>\n${activeProject.css}\n</style>`
    const scriptTag = `<script>\n${safeJs}\n</script>`
    let document = activeProject.html || '<!doctype html><html><head></head><body></body></html>'

    if (/<\/head>/i.test(document)) {
      document = document.replace(/<\/head>/i, `${styleTag}</head>`)
    } else {
      document = `${styleTag}${document}`
    }

    if (/<\/body>/i.test(document)) {
      document = document.replace(/<\/body>/i, `${scriptTag}</body>`)
    } else {
      document += scriptTag
    }

    return document
  }, [activeProject, previewKey])

  async function createProject(template?: Template) {
    if (!template) {
      setError('Please choose a template before creating your website.')
      return
    }
    const name = (projectName || template.name || '').trim()
    if (!name) {
      setError('Please enter a project name.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const project = await apiRequest<Project>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: projectDescription.trim(),
        }),
      })

      let editorProject = project as EditorProject

      if (template) {
        editorProject = await apiRequest<EditorProject>(`/projects/${project.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            html: template.html,
            css: template.css,
            javascript: template.javascript,
          }),
        })
      }

      setProjectName('')
      setProjectDescription('')
      setSelectedTemplateId('')
      setShowCreate(false)
      setActiveProject(editorProject)
      setEditorTab('html')
      setShowCodeEditor(true)
      setView('editor')
      setNotice(`"${name}" was created. You can start editing.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Project creation failed.')
    } finally {
      setBusy(false)
    }
  }

  async function renameProject(project: Project) {
    const name = window.prompt('Enter a new project name:', project.name)
    if (name === null || !name.trim() || name.trim() === project.name) return

    try {
      await apiRequest<Project>(`/projects/${project.id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: name.trim() }),
      })
      setNotice('Project renamed successfully.')
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename project.')
    }
  }

  async function deleteProject(project: Project) {
    if (!window.confirm(`Delete "${project.name}"? This cannot be undone.`)) return

    try {
      await apiRequest<void>(`/projects/${project.id}`, { method: 'DELETE' })
      setNotice(`"${project.name}" was deleted.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete project.')
    }
  }

  async function openEditor(project: Project) {
    setError('')
    setNotice('')
    setBusy(true)

    try {
      const fullProject = await apiRequest<EditorProject>(`/projects/${project.id}`)
      setActiveProject(fullProject)
      setEditorTab('html')
      setShowCodeEditor(true)
      setView('editor')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open this project.')
    } finally {
      setBusy(false)
    }
  }

  async function saveProject() {
    if (!activeProject) return

    setSaving(true)
    setError('')

    try {
      const saved = await apiRequest<EditorProject>(`/projects/${activeProject.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: activeProject.name,
          html: activeProject.html,
          css: activeProject.css,
          javascript: activeProject.javascript,
        }),
      })

      setActiveProject(saved)
      setNotice('Project saved successfully.')
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this project.')
    } finally {
      setSaving(false)
    }
  }

  function updateEditorCode(value: string) {
    if (!activeProject) return
    setActiveProject({ ...activeProject, [editorTab]: value })
  }

  function navigate(next: View) {
    setView(next)
    setError('')
    setNotice('')
  }

  return (
    <div className="forge-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => {
          event.preventDefault()
          navigate('projects')
        }}>
          <span className="brand-mark"><Code2 size={22} /></span>
          <span className="brand-copy">
            <strong>DEV FORGE</strong>
            <small>WEB BUILDER</small>
          </span>
        </a>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={view === 'projects' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('projects')}>
            <LayoutDashboard size={18} /> Dashboard
          </button>
          <button className={view === 'templates' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('templates')}>
            <Layers3 size={18} /> Templates
          </button>
          <button className={view === 'settings' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('settings')}>
            <Settings size={18} /> Settings
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="plan-card">
            <span className="plan-icon"><Sparkles size={17} /></span>
            <strong>Build something great.</strong>
            <p>Your next website starts here.</p>
            <button onClick={() => setShowCreate(true)}>New project <ArrowUpRight size={15} /></button>
          </div>
          <div className="sidebar-status">
            <span className={apiOnline ? 'status-dot online' : 'status-dot'} />
            {apiOnline ? 'API connected' : 'API not connected'}
          </div>
          <div className="sidebar-version">DEV FORGE · EARLY ACCESS</div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span><span className="crumb-slash">/</span>
            <strong>{view === 'projects' ? 'Dashboard' : view === 'templates' ? 'Templates' : view === 'settings' ? 'Settings' : activeProject?.name || 'Editor'}</strong>
          </div>
          <div className="topbar-actions">
            <span className={apiOnline ? 'connection-pill connected' : 'connection-pill'}>
              <span className="status-dot" />
              {apiOnline ? 'Connected' : 'Disconnected'}
            </span>
            <button className="icon-button" title="Refresh data" onClick={() => void loadData()}>
              <RefreshCw size={17} />
            </button>
            <button className="secondary-button" onClick={logout}>Log out</button>
          </div>
        </header>

        <div className="page-content">
          {error && (
            <div className="alert error-alert" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
              <button onClick={() => setError('')} aria-label="Dismiss error"><X size={17} /></button>
            </div>
          )}
          {notice && (
            <div className="alert success-alert" role="status">
              <Check size={18} />
              <span>{notice}</span>
              <button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={17} /></button>
            </div>
          )}

          {view === 'projects' && (
            <>
              <section className="welcome-row">
                <div>
                  <div className="eyebrow"><span className="eyebrow-line" /> YOUR CREATIVE WORKSPACE</div>
                  <h1>Build without limits<span>.</span></h1>
                  <p className="page-subtitle">Your ideas, your code, your websites. All in one place.</p>
                </div>
                <button className="primary-button" onClick={() => setShowCreate(true)}>
                  <Plus size={18} /> Create project
                </button>
              </section>

              <section className="stats-grid">
                <div className="stat-card">
                  <div className="stat-top"><span>YOUR PROJECTS</span><FolderOpen size={18} /></div>
                  <strong>{loading ? '—' : projects.length}</strong>
                  <small>Projects in your workspace</small>
                </div>
                <div className="stat-card">
                  <div className="stat-top"><span>AVAILABLE TEMPLATES</span><Layers3 size={18} /></div>
                  <strong>{loading ? '—' : templates.length}</strong>
                  <small>Starting points to explore</small>
                </div>
                <div className="stat-card">
                  <div className="stat-top"><span>PLATFORM STATUS</span><Globe2 size={18} /></div>
                  <strong className={apiOnline ? 'stat-online' : 'stat-offline'}>{apiOnline ? 'Online' : 'Offline'}</strong>
                  <small>Backend connection</small>
                </div>
              </section>

              <section className="projects-section">
                <div className="section-heading">
                  <div>
                    <h2>Your projects</h2>
                    <p>Manage and continue working on your websites.</p>
                  </div>
                  <div className="project-tools">
                    <label className="search-box">
                      <Search size={17} />
                      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects..." />
                    </label>
                    <button className="secondary-button" onClick={() => setShowCreate(true)}><Plus size={16} /> New</button>
                  </div>
                </div>

                {loading ? (
                  <div className="loading-state"><LoaderCircle className="spin" size={24} /><span>Loading your workspace...</span></div>
                ) : filteredProjects.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon"><FolderOpen size={27} /></div>
                    <h3>{search ? 'No matching projects' : 'Your workspace is ready.'}</h3>
                    <p>{search ? 'Try a different search term.' : 'Create your first website or start with one of our templates.'}</p>
                    {!search && <button className="primary-button" onClick={() => setShowCreate(true)}><Plus size={17} /> Create your first project</button>}
                  </div>
                ) : (
                  <div className="project-grid">
                    {filteredProjects.map((project) => (
                      <article className="project-card" key={project.id}>
                        <div className="project-preview">
                          <div className="preview-browser">
                            <span /><span /><span />
                          </div>
                          <div className="preview-content">
                            <div className="preview-logo">{project.name.slice(0, 1).toUpperCase()}</div>
                            <div className="preview-line wide" />
                            <div className="preview-line short" />
                            <div className="preview-button" />
                          </div>
                          <div className="project-type">WEBSITE PROJECT</div>
                        </div>
                        <div className="project-card-body">
                          <div className="project-title-row">
                            <h3 title={project.name}>{project.name}</h3>
                            <div className="project-menu">
                              <button className="icon-button small" title="Project actions" onClick={() => {
                                const action = window.prompt('Type "rename" or "delete":')
                                if (action?.toLowerCase() === 'rename') void renameProject(project)
                                if (action?.toLowerCase() === 'delete') void deleteProject(project)
                              }}><MoreHorizontal size={18} /></button>
                            </div>
                          </div>
                          <p className="project-description">{project.description || 'No description added yet.'}</p>
                          <div className="project-card-footer">
                            <span><Clock3 size={14} /> Updated {formatDate(project.updated_at)}</span>
                            <button onClick={() => openEditor(project)}>Open <ArrowUpRight size={14} /></button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {view === 'templates' && (
            <section className="subpage">
              <div className="eyebrow"><span className="eyebrow-line" /> START WITH A FOUNDATION</div>
              <h1>Template library<span>.</span></h1>
              <p className="page-subtitle">Choose a starting point for your next website.</p>
              {loading ? <div className="loading-state"><LoaderCircle className="spin" size={24} /> Loading templates...</div> : (
                <div className="template-grid">
                  {templates.map((template) => (
                    <article className="template-card" key={template.id}>
                      <div className={`template-art template-${template.id}`}>
                        <div className="template-art-window">
                          <span /><span /><span />
                          <div className="template-art-title">{template.name}</div>
                          <div className="template-art-line" />
                          <div className="template-art-line short" />
                        </div>
                      </div>
                      <div className="template-info">
                        <span className="template-category">{template.category}</span>
                        <h3>{template.name}</h3>
                        <p>{template.description}</p>
                        <button className="secondary-button full-button" onClick={() => {
                          setProjectName(template.name)
                          setProjectDescription(template.description)
                          void createProject(template)
                        }} disabled={busy}>
                          {busy ? 'Creating...' : 'Use this template'} <ArrowUpRight size={15} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {view === 'editor' && activeProject && (
            <section className="editor-page">
              <div className="editor-heading">
                <div>
                  <div className="eyebrow"><span className="eyebrow-line" /> WEBSITE WORKSPACE</div>
                  <input className="editor-name-input" aria-label="Project name"
                    maxLength={100} value={activeProject.name}
                    onChange={(event) => setActiveProject({ ...activeProject, name: event.target.value })} />
                  <p className="page-subtitle">Edit your project name, code and website preview.</p>
                </div>
                <div className="editor-actions">
                  <button className="secondary-button" onClick={() => navigate('projects')}>Back to projects</button>
                  <button className="secondary-button" onClick={() => setShowCodeEditor((visible) => !visible)}>
                    <Code2 size={15} /> {showCodeEditor ? 'Hide code editor' : 'Show code editor'}
                  </button>
                  <button className="secondary-button" onClick={() => setShowWebEditor((visible) => !visible)}>
                    {showWebEditor ? 'Hide web editor' : 'Show web editor'}
                  </button>
                  <button className="secondary-button" onClick={() => setPreviewKey((key) => key + 1)}>
                    <RefreshCw size={15} /> Refresh preview
                  </button>
                  <button className="primary-button" onClick={() => void saveProject()} disabled={saving}>
                    {saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
                    {saving ? 'Saving...' : 'Save project'}
                  </button>
                </div>
              </div>

              <PublishPanel key={activeProject.id} projectId={activeProject.id} />

              <div className={`editor-workspace${showCodeEditor ? '' : ' editor-workspace-preview-only'}${showWebEditor ? ' has-web-editor' : ''}`}>
                {showCodeEditor && <section className="editor-code-panel">
                  <div className="editor-panel-top">
                    <div><Code2 size={16} /><strong>CODE EDITOR</strong></div>
                    <span>{editorTab.toUpperCase()}</span>
                  </div>

                  <div className="editor-tabs" role="tablist" aria-label="Code files">
                    {(['html', 'css', 'javascript'] as EditorTab[]).map((tab) => (
                      <button
                        key={tab}
                        role="tab"
                        aria-selected={editorTab === tab}
                        className={editorTab === tab ? 'editor-tab active' : 'editor-tab'}
                        onClick={() => setEditorTab(tab)}
                      >
                        {tab === 'javascript' ? 'JavaScript' : tab.toUpperCase()}
                      </button>
                    ))}
                  </div>

                  <textarea
                    className="editor-textarea"
                    aria-label={`${editorTab} code`}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    value={activeProject[editorTab]}
                    onChange={(event) => updateEditorCode(event.target.value)}
                  />

                  <div className="editor-code-footer">
                    {activeProject[editorTab].split('\n').length} lines · Click Save project to keep your changes.
                  </div>
                </section>}

                <section className="editor-preview-panel">
                  <div className="editor-panel-top">
                    <div><Globe2 size={16} /><strong>LIVE PREVIEW</strong></div>
                    <span>LOCAL PREVIEW</span>
                  </div>
                  <div className="preview-address"><span className="preview-live-dot" /> Your website preview</div>
                  <iframe
                    key={previewKey}
                    className="website-preview-frame"
                    title={`${activeProject.name} website preview`}
                    sandbox="allow-scripts"
                    srcDoc={previewDocument}
                  />
                </section>

                {showWebEditor && <WebEditor html={activeProject.html} css={activeProject.css}
                  onChange={(changes) => setActiveProject((project) => project && { ...project, ...changes })} />}
              </div>
            </section>
          )}

          {view === 'settings' && (
            <section className="subpage">
              <div className="eyebrow"><span className="eyebrow-line" /> WORKSPACE CONFIGURATION</div>
              <h1>Settings<span>.</span></h1>
              <p className="page-subtitle">Application and connection information.</p>
              <div className="settings-panel">
                <div className="settings-heading"><Settings size={19} /><div><h3>Backend connection</h3><p>Connection to your local DEV FORGE API.</p></div></div>
                <div className="settings-row"><span>API endpoint</span><code>/api</code></div>
                <div className="settings-row"><span>Connection status</span><strong className={apiOnline ? 'stat-online' : 'stat-offline'}>{apiOnline ? 'Connected' : 'Not connected'}</strong></div>
                <div className="settings-row"><span>Projects loaded</span><strong>{projects.length}</strong></div>
                <button className="secondary-button" onClick={() => void loadData()}><RefreshCw size={16} /> Test connection</button>
              </div>
              <AccountPanel />
              <PlanPanel />
            </section>
          )}
        </div>

        <footer className="main-footer">
          <span>DEV FORGE WEB BUILDER</span>
          <span>CREATE · DESIGN · BUILD</span>
        </footer>
      </main>

      {showCreate && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowCreate(false)
        }}>
          <section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-title">
            <div className="modal-heading">
              <div><span className="modal-icon"><Plus size={19} /></span><h2 id="create-title">Create a project</h2></div>
              <button className="icon-button" onClick={() => setShowCreate(false)} aria-label="Close"><X size={19} /></button>
            </div>
            <p className="modal-description">Choose a template, then name your new website.</p>
            <label className="field-label" htmlFor="project-template">Choose a template</label>
            <select id="project-template" className="form-input template-select"
              value={selectedTemplateId}
              onChange={(event) => {
                const template = templates.find((item) => item.id === event.target.value)
                setSelectedTemplateId(event.target.value)
                if (template) {
                  setProjectName(template.name)
                  setProjectDescription(template.description)
                }
              }} required>
              <option value="">Select a template...</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>{template.name} · {template.category}</option>
              ))}
            </select>
            <label className="field-label" htmlFor="project-name">Project name</label>
            <input id="project-name" className="form-input" autoFocus maxLength={100} value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="My awesome website" />
            <label className="field-label" htmlFor="project-description">Description <span>OPTIONAL</span></label>
            <textarea id="project-description" className="form-input description-input" maxLength={1000} value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} placeholder="What are you building?" />
            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setShowCreate(false)} disabled={busy}>Cancel</button>
              <button className="primary-button"
                onClick={() => void createProject(templates.find((template) => template.id === selectedTemplateId))}
                disabled={busy || !selectedTemplateId || !projectName.trim()}>
                {busy ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}
                Create project
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
