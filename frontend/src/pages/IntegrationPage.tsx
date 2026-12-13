import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from '../components/Icon'
import { ConfirmModal } from '../components/Modal'
import { api, API_URL } from '../lib/api'
import { useAuth, useToast } from '../lib/contexts'

type WidgetSettings = {
  title: string
  welcome: string
  color: string
  position: 'right' | 'left'
  teaser: string
  suggestions: string
}

const DEFAULTS: WidgetSettings = {
  title: 'Assistant',
  welcome: 'Bonjour. Posez-moi votre question, je réponds à partir de nos documents.',
  color: '#2b3bff',
  position: 'right',
  teaser: 'Une question ? Je réponds en quelques secondes.',
  suggestions: '',
}

const SWATCHES = ['#2b3bff', '#0c0f1a', '#0f8a5f', '#e0241b', '#ff6a00', '#8a2be2', '#0090b8', '#c7f000']
const SETTINGS_KEY = 'docassist.widgetSettings'
const WIDGET_SRC = `${window.location.origin}/widget.js`

type DocAssistGlobal = { mount: (o: Record<string, unknown>) => { destroy: () => void } | null }

function loadWidgetScript(): Promise<DocAssistGlobal> {
  const w = window as unknown as { DocAssist?: DocAssistGlobal }
  if (w.DocAssist) return Promise.resolve(w.DocAssist)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = '/widget.js'
    s.onload = () => (w.DocAssist ? resolve(w.DocAssist) : reject(new Error('widget')))
    s.onerror = reject
    document.head.appendChild(s)
  })
}

function attr(name: string, value: string) {
  return value ? `\n  data-${name}="${value.replace(/"/g, '&quot;')}"` : ''
}

export function IntegrationPage() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [settings, setSettings] = useState<WidgetSettings>(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') }
    } catch {
      return DEFAULTS
    }
  })
  const [tab, setTab] = useState<'html' | 'react' | 'cms'>('html')
  const [origins, setOrigins] = useState<string[]>(user?.widget_origins ?? [])
  const [originDraft, setOriginDraft] = useState('')
  const [originError, setOriginError] = useState<string | null>(null)
  const [savingOrigins, setSavingOrigins] = useState(false)
  const [confirmRegen, setConfirmRegen] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [previewKey, setPreviewKey] = useState(0)
  const previewRef = useRef<HTMLDivElement>(null)

  const key = user?.widget_key ?? ''
  const originsDirty = JSON.stringify([...origins].sort()) !== JSON.stringify([...(user?.widget_origins ?? [])].sort())
  const dashboardBlocked = (user?.widget_origins.length ?? 0) > 0 && !user?.widget_origins.includes(window.location.origin.toLowerCase())

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  }, [settings])

  const set = <K extends keyof WidgetSettings>(k: K, v: WidgetSettings[K]) => setSettings((s) => ({ ...s, [k]: v }))

  const suggestionList = settings.suggestions
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4)

  // Live preview: remount the real widget (debounced) whenever a setting changes.
  useEffect(() => {
    const container = previewRef.current
    if (!container || !key) return
    let instance: { destroy: () => void } | null = null
    let cancelled = false
    const timer = window.setTimeout(() => {
      loadWidgetScript()
        .then((DocAssist) => {
          if (cancelled) return
          container.innerHTML = ''
          instance = DocAssist.mount({
            key,
            api: API_URL,
            title: settings.title,
            welcome: settings.welcome,
            color: settings.color,
            position: settings.position,
            teaser: settings.teaser,
            suggestions: suggestionList,
            container,
            open: true,
          })
        })
        .catch(() => toast("Impossible de charger l'aperçu du widget", 'error'))
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      instance?.destroy()
    }
    // suggestionList is derived from settings.suggestions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, settings, previewKey, toast])

  const snippet = useMemo(() => {
    const attrs =
      attr('key', key) +
      attr('api', API_URL) +
      attr('title', settings.title !== DEFAULTS.title ? settings.title : '') +
      attr('welcome', settings.welcome !== DEFAULTS.welcome ? settings.welcome : '') +
      attr('color', settings.color !== DEFAULTS.color ? settings.color : '') +
      attr('position', settings.position === 'left' ? 'left' : '') +
      (settings.teaser ? attr('teaser', settings.teaser !== DEFAULTS.teaser ? settings.teaser : '') : '\n  data-teaser="false"') +
      attr('suggestions', suggestionList.join(' | '))

    if (tab === 'react') {
      const props = [
        ['key', key],
        ['api', API_URL],
        settings.title !== DEFAULTS.title && ['title', settings.title],
        settings.welcome !== DEFAULTS.welcome && ['welcome', settings.welcome],
        settings.color !== DEFAULTS.color && ['color', settings.color],
        settings.position === 'left' && ['position', 'left'],
        !settings.teaser ? ['teaser', 'false'] : settings.teaser !== DEFAULTS.teaser && ['teaser', settings.teaser],
        suggestionList.length > 0 && ['suggestions', suggestionList.join(' | ')],
      ].filter(Boolean) as string[][]
      return `import { useEffect } from 'react'

export function DocAssistWidget() {
  useEffect(() => {
    const s = document.createElement('script')
    s.src = '${WIDGET_SRC}'
    s.defer = true
${props.map(([k, v]) => `    s.dataset.${k} = ${JSON.stringify(v)}`).join('\n')}
    document.body.appendChild(s)
    return () => {
      s.remove()
      document.querySelector('[data-docassist]')?.remove()
    }
  }, [])
  return null
}`
    }
    return `<!-- DocAssist : à coller juste avant </body> -->
<script src="${WIDGET_SRC}"${attrs}
  defer></script>`
  }, [key, settings, suggestionList, tab])

  function copy(text: string, label = 'Code copié') {
    navigator.clipboard.writeText(text).then(
      () => toast(label),
      () => toast('Copie impossible', 'error'),
    )
  }

  function addOrigin() {
    const value = originDraft.trim().replace(/\/+$/, '').toLowerCase()
    if (!value) return
    let normalized: string
    try {
      const url = new URL(value.includes('://') ? value : `https://${value}`)
      normalized = url.origin
    } catch {
      setOriginError('Adresse invalide. Exemple : https://monsite.com')
      return
    }
    if (origins.includes(normalized)) {
      setOriginError('Ce site est déjà dans la liste.')
      return
    }
    if (origins.length >= 20) {
      setOriginError('20 sites maximum.')
      return
    }
    setOrigins((list) => [...list, normalized])
    setOriginDraft('')
    setOriginError(null)
  }

  function onOriginKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addOrigin()
    } else if (e.key === 'Backspace' && !originDraft && origins.length) {
      setOrigins((list) => list.slice(0, -1))
    }
  }

  async function saveOrigins() {
    setSavingOrigins(true)
    try {
      const updated = await api.updateMe({ widget_origins: origins })
      setUser(updated)
      setOrigins(updated.widget_origins)
      toast('Sites autorisés enregistrés')
      setPreviewKey((k) => k + 1)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Enregistrement impossible', 'error')
    } finally {
      setSavingOrigins(false)
    }
  }

  async function regenerate() {
    setRegenerating(true)
    try {
      const updated = await api.regenerateWidgetKey()
      setUser(updated)
      toast('Nouvelle clé générée — mettez à jour le code sur vos sites')
      setConfirmRegen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Régénération impossible', 'error')
    } finally {
      setRegenerating(false)
    }
  }

  return (
    <div className="page page--wide">
      <header className="page__head">
        <div>
          <p className="eyebrow">Widget</p>
          <h1>
            Votre assistant, <span className="marker">sur votre site</span>.
          </h1>
          <p className="muted">Une bulle de chat en bas de page, qui répond à vos visiteurs à partir de votre bibliothèque. Une seule ligne de code.</p>
        </div>
      </header>

      <div className="integration">
        <div className="integration__steps">
          <section className="step">
            <div className="step__num">1</div>
            <div className="step__body">
              <h3>Personnalisez</h3>
              <div className="form-grid">
                <label className="field">
                  <span className="field__label">Nom affiché</span>
                  <input value={settings.title} maxLength={40} onChange={(e) => set('title', e.target.value)} />
                </label>
                <div className="field">
                  <span className="field__label">Position</span>
                  <div className="segmented segmented--full">
                    <button className={settings.position === 'left' ? 'is-on' : ''} onClick={() => set('position', 'left')}>
                      ← Gauche
                    </button>
                    <button className={settings.position === 'right' ? 'is-on' : ''} onClick={() => set('position', 'right')}>
                      Droite →
                    </button>
                  </div>
                </div>
                <div className="field field--full">
                  <span className="field__label">Couleur</span>
                  <div className="swatches">
                    {SWATCHES.map((c) => (
                      <button
                        key={c}
                        className={`swatch ${settings.color === c ? 'is-on' : ''}`}
                        style={{ background: c }}
                        onClick={() => set('color', c)}
                        aria-label={`Couleur ${c}`}
                      />
                    ))}
                    <label className="swatch swatch--custom" title="Couleur personnalisée">
                      <input type="color" value={settings.color} onChange={(e) => set('color', e.target.value)} />
                      <Icon name="edit" size={14} />
                    </label>
                    <code className="swatch__value">{settings.color}</code>
                  </div>
                </div>
                <label className="field field--full">
                  <span className="field__label">Message d'accueil</span>
                  <textarea rows={2} maxLength={300} value={settings.welcome} onChange={(e) => set('welcome', e.target.value)} />
                </label>
                <label className="field field--full">
                  <span className="field__label">
                    Bulle d'invitation <small>vide = désactivée</small>
                  </span>
                  <input value={settings.teaser} maxLength={120} onChange={(e) => set('teaser', e.target.value)} />
                </label>
                <label className="field field--full">
                  <span className="field__label">
                    Questions suggérées <small>une par ligne · 4 max</small>
                  </span>
                  <textarea
                    rows={3}
                    placeholder={'Quels sont vos horaires ?\nComment suivre ma commande ?'}
                    value={settings.suggestions}
                    onChange={(e) => set('suggestions', e.target.value)}
                  />
                </label>
              </div>
              <button className="link" onClick={() => setSettings(DEFAULTS)}>
                Réinitialiser
              </button>
            </div>
          </section>

          <section className="step">
            <div className="step__num">2</div>
            <div className="step__body">
              <h3>Copiez le code</h3>
              <div className="tabs">
                {(
                  [
                    ['html', 'HTML'],
                    ['react', 'React / Next.js'],
                    ['cms', 'WordPress, Shopify, Wix…'],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
                    {label}
                  </button>
                ))}
              </div>
              {tab === 'cms' ? (
                <ol className="cms-steps">
                  <li>
                    Copiez le code de l'onglet <strong>HTML</strong>.
                  </li>
                  <li>
                    <strong>WordPress</strong> : extension « WPCode » → <em>Pied de page</em>. <strong>Shopify</strong> : Thème → Modifier le code →{' '}
                    <code>theme.liquid</code>, avant <code>&lt;/body&gt;</code>. <strong>Wix / Webflow</strong> : Paramètres → Code personnalisé → <em>Fin du body</em>.
                  </li>
                  <li>Publiez : la bulle apparaît en bas de chaque page.</li>
                </ol>
              ) : (
                <div className="code">
                  <pre>{snippet}</pre>
                  <button className="btn btn--primary btn--sm code__copy" onClick={() => copy(snippet)}>
                    <Icon name="copy" size={15} /> Copier
                  </button>
                </div>
              )}
            </div>
          </section>

          <section className="step">
            <div className="step__num">3</div>
            <div className="step__body">
              <h3>Sécurisez</h3>
              <div className="field">
                <span className="field__label">Sites autorisés</span>
                <div className={`chips-input ${originError ? 'is-error' : ''}`} onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement)?.focus()}>
                  {origins.map((o) => (
                    <span key={o} className="chip-tag">
                      <Icon name="globe" size={13} />
                      {o}
                      <button onClick={() => setOrigins((list) => list.filter((x) => x !== o))} aria-label={`Retirer ${o}`}>
                        <Icon name="x" size={12} />
                      </button>
                    </span>
                  ))}
                  <input
                    value={originDraft}
                    placeholder={origins.length ? 'Ajouter…' : 'https://monsite.com puis Entrée'}
                    onChange={(e) => {
                      setOriginDraft(e.target.value)
                      setOriginError(null)
                    }}
                    onKeyDown={onOriginKey}
                    onBlur={addOrigin}
                  />
                </div>
                {originError ? (
                  <span className="field__hint is-error">{originError}</span>
                ) : origins.length === 0 ? (
                  <span className="field__hint is-warn">
                    <Icon name="alert" size={13} /> Aucune restriction : n'importe quel site peut utiliser votre widget.
                  </span>
                ) : (
                  <span className="field__hint">Seuls ces sites pourront afficher le widget.</span>
                )}
              </div>
              {originsDirty && (
                <div className="row-actions">
                  <button className="btn btn--ghost btn--sm" onClick={() => setOrigins(user?.widget_origins ?? [])}>
                    Annuler
                  </button>
                  <button className="btn btn--primary btn--sm" onClick={saveOrigins} disabled={savingOrigins}>
                    {savingOrigins && <span className="spinner" />}
                    Enregistrer
                  </button>
                </div>
              )}

              <div className="keybox">
                <div>
                  <span className="field__label">
                    <Icon name="key" size={14} /> Clé publique
                  </span>
                  <code>{key}</code>
                </div>
                <div className="keybox__actions">
                  <button className="icon-btn" onClick={() => copy(key, 'Clé copiée')} aria-label="Copier la clé">
                    <Icon name="copy" size={16} />
                  </button>
                  <button className="btn btn--ghost btn--sm" onClick={() => setConfirmRegen(true)}>
                    <Icon name="refresh" size={15} /> Régénérer
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside className="preview">
          <div className="preview__label">
            <span>
              <i className="live-dot" /> Aperçu en direct
            </span>
            <button className="link" onClick={() => setPreviewKey((k) => k + 1)}>
              <Icon name="refresh" size={13} /> Recharger
            </button>
          </div>
          <div className="browser">
            <div className="browser__bar">
              <span className="browser__dots">
                <i />
                <i />
                <i />
              </span>
              <span className="browser__url">
                <Icon name="shield" size={12} /> {origins[0]?.replace(/^https?:\/\//, '') ?? 'votre-site.com'}
              </span>
            </div>
            <div className="browser__page">
              <div className="fake-site" aria-hidden="true">
                <div className="fake-site__nav">
                  <b />
                  <i />
                  <i />
                  <i />
                </div>
                <div className="fake-site__hero">
                  <span />
                  <span />
                  <span className="short" />
                </div>
                <div className="fake-site__cards">
                  <i />
                  <i />
                  <i />
                </div>
              </div>
              <div className="browser__widget" ref={previewRef} />
            </div>
          </div>
          {dashboardBlocked && (
            <p className="preview__note">
              <Icon name="info" size={14} /> L'aperçu peut afficher « site non autorisé » : ajoutez <code>{window.location.origin}</code> aux sites autorisés pour tester ici.
            </p>
          )}
          <p className="preview__note">Les messages envoyés depuis l'aperçu sont réels et apparaissent dans l'onglet « Visiteurs » de vos discussions.</p>
        </aside>
      </div>

      {confirmRegen && (
        <ConfirmModal
          title="Régénérer la clé ?"
          message="L'ancienne clé cessera immédiatement de fonctionner : le widget disparaîtra des sites qui l'utilisent tant que vous n'aurez pas collé le nouveau code."
          confirmLabel="Régénérer"
          busy={regenerating}
          onConfirm={regenerate}
          onClose={() => setConfirmRegen(false)}
        />
      )}
    </div>
  )
}
