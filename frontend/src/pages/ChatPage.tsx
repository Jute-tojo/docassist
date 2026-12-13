import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Answer } from '../components/Answer'
import { Icon } from '../components/Icon'
import { ConfirmModal } from '../components/Modal'
import { api, type Conversation, type DocumentItem, type Message, type Source } from '../lib/api'
import { useAuth, useToast } from '../lib/contexts'
import { clockTime, dateGroup, plural, relativeTime } from '../lib/format'
import { navigate } from '../lib/router'

const MAX_QUESTION = 500
const NOT_FOUND = 'Je ne trouve pas cette information dans les documents.'

type Filter = 'all' | 'app' | 'widget'

const SUGGESTIONS = [
  'Résume les points essentiels de mes documents',
  'Quelles sont les dates ou délais importants ?',
  'Quelles conditions faut-il remplir ?',
  'Qui contacter en cas de problème ?',
]

export function ChatPage({ conversationId }: { conversationId: string | null }) {
  const toast = useToast()
  const { user } = useAuth()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [documents, setDocuments] = useState<DocumentItem[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [threadLoading, setThreadLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [toDelete, setToDelete] = useState<Conversation | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Id of the thread created by the last send: its messages are already in state.
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [prevId, setPrevId] = useState(conversationId)
  const tempId = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const current = conversations.find((c) => c.id === conversationId) ?? null
  const readOnly = current?.source === 'widget'

  useEffect(() => {
    api
      .listConversations()
      .then(setConversations)
      .catch((e) => toast(e.message, 'error'))
      .finally(() => setListLoading(false))
    api
      .listDocuments()
      .then(setDocuments)
      .catch(() => setDocuments([]))
  }, [toast])

  // Reset per-thread UI state when the route changes (done during render, not in an effect).
  if (prevId !== conversationId) {
    setPrevId(conversationId)
    setError(null)
    setHistoryOpen(false)
    if (conversationId !== createdId) {
      setCreatedId(null)
      setMessages([])
      setThreadLoading(Boolean(conversationId))
    }
  }

  useEffect(() => {
    if (!conversationId || conversationId === createdId) return
    let cancelled = false
    api
      .getConversation(conversationId)
      .then((detail) => !cancelled && setMessages(detail.messages))
      .catch((e) => {
        if (cancelled) return
        toast(e.message, 'error')
        navigate('/chat')
      })
      .finally(() => !cancelled && setThreadLoading(false))
    return () => {
      cancelled = true
    }
  }, [conversationId, createdId, toast])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 180) + 'px'
  }, [draft])

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const visible = conversations.filter(
      (c) => (filter === 'all' || c.source === filter) && (!q || c.title.toLowerCase().includes(q)),
    )
    const map = new Map<string, Conversation[]>()
    for (const c of visible) {
      const g = dateGroup(c.updated_at)
      map.set(g, [...(map.get(g) ?? []), c])
    }
    return [...map.entries()]
  }, [conversations, filter, query])

  const counts = useMemo(
    () => ({
      all: conversations.length,
      app: conversations.filter((c) => c.source === 'app').length,
      widget: conversations.filter((c) => c.source === 'widget').length,
    }),
    [conversations],
  )

  async function send(text: string) {
    const question = text.trim()
    if (question.length < 2 || sending || readOnly) return
    setError(null)
    setDraft('')
    setSending(true)
    const temp: Message = {
      id: --tempId.current,
      role: 'user',
      content: question,
      sources: [],
      created_at: new Date().toISOString(),
    }
    setMessages((m) => [...m, temp])

    try {
      const res = await api.chat(question, conversationId)
      setMessages((m) => [...m, res.message])
      const now = new Date().toISOString()
      setConversations((list) => {
        const existing = list.find((c) => c.id === res.conversation_id)
        const updated: Conversation = existing
          ? { ...existing, updated_at: now }
          : { id: res.conversation_id, title: question.slice(0, 80), source: 'app', created_at: now, updated_at: now }
        return [updated, ...list.filter((c) => c.id !== res.conversation_id)]
      })
      if (!conversationId) {
        setCreatedId(res.conversation_id)
        navigate(`/chat/${res.conversation_id}`)
      }
    } catch (e) {
      // Give the question back so nothing typed is lost.
      setMessages((m) => m.filter((msg) => msg.id !== temp.id))
      setDraft(question)
      setError(e instanceof Error ? e.message : 'Envoi impossible.')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send(draft)
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await api.deleteConversation(toDelete.id)
      setConversations((list) => list.filter((c) => c.id !== toDelete.id))
      if (toDelete.id === conversationId) navigate('/chat')
      toast('Conversation supprimée')
      setToDelete(null)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Suppression impossible', 'error')
    } finally {
      setDeleting(false)
    }
  }

  function newChat() {
    navigate('/chat')
    setDraft('')
    inputRef.current?.focus()
  }

  const showEmpty = !conversationId && messages.length === 0 && !sending
  const noDocs = documents !== null && documents.length === 0

  return (
    <div className="chat">
      <aside className={`history ${historyOpen ? 'is-open' : ''}`}>
        <div className="history__head">
          <div className="history__title">
            <Icon name="history" size={16} />
            <span>Historique</span>
            <span className="count">{counts.all}</span>
          </div>
          <button className="btn btn--primary btn--sm" onClick={newChat}>
            <Icon name="plus" size={16} /> Nouvelle
          </button>
        </div>

        <label className="search">
          <Icon name="search" size={16} />
          <input placeholder="Rechercher une discussion…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {query && (
            <button className="icon-btn icon-btn--xs" onClick={() => setQuery('')} aria-label="Effacer">
              <Icon name="x" size={14} />
            </button>
          )}
        </label>

        <div className="segmented" role="tablist">
          {(
            [
              ['all', 'Toutes'],
              ['app', 'Moi'],
              ['widget', 'Visiteurs'],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filter === id} className={filter === id ? 'is-on' : ''} onClick={() => setFilter(id)}>
              {label} <span>{counts[id]}</span>
            </button>
          ))}
        </div>

        <div className="history__list">
          {listLoading &&
            [0, 1, 2, 3].map((i) => <div key={i} className="skeleton skeleton--row" style={{ animationDelay: `${i * 90}ms` }} />)}

          {!listLoading && groups.length === 0 && (
            <div className="history__empty">
              {query ? (
                <>Aucun résultat pour « {query} ».</>
              ) : filter === 'widget' ? (
                <>Les questions posées par les visiteurs de votre site apparaîtront ici.</>
              ) : (
                <>Vos discussions apparaîtront ici.</>
              )}
            </div>
          )}

          {groups.map(([group, items]) => (
            <section key={group} className="history__group">
              <h4>{group}</h4>
              {items.map((c) => (
                <div key={c.id} className={`thread ${c.id === conversationId ? 'is-active' : ''}`}>
                  <a href={`#/chat/${c.id}`} className="thread__link">
                    <span className={`thread__dot thread__dot--${c.source}`} title={c.source === 'widget' ? 'Visiteur du site' : 'Vous'} />
                    <span className="thread__title">{c.title}</span>
                    <span className="thread__time">{relativeTime(c.updated_at)}</span>
                  </a>
                  <button className="icon-btn icon-btn--xs thread__del" onClick={() => setToDelete(c)} aria-label="Supprimer la conversation">
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              ))}
            </section>
          ))}
        </div>
      </aside>
      {historyOpen && <div className="history__scrim" onClick={() => setHistoryOpen(false)} />}

      <section className="thread-view">
        <header className="thread-view__head">
          <button className="icon-btn history-toggle" onClick={() => setHistoryOpen(true)} aria-label="Afficher l'historique">
            <Icon name="panel" />
          </button>
          <div className="thread-view__title">
            <h2>{current ? current.title : 'Nouvelle discussion'}</h2>
            <span className="muted">
              {current ? (
                <>
                  <span className={`badge badge--${current.source}`}>{current.source === 'widget' ? 'Visiteur du site' : 'Dashboard'}</span>
                  {plural(messages.filter((m) => m.role === 'user').length, 'question')}
                </>
              ) : documents ? (
                <>Interroge {plural(documents.length, 'document')} de votre bibliothèque</>
              ) : (
                ' '
              )}
            </span>
          </div>
          {current && (
            <button className="btn btn--ghost btn--sm" onClick={newChat}>
              <Icon name="plus" size={16} /> Nouvelle
            </button>
          )}
        </header>

        <div className="thread-view__scroll" ref={scrollRef}>
          {threadLoading ? (
            <div className="messages">
              <div className="skeleton skeleton--bubble-right" />
              <div className="skeleton skeleton--bubble" />
            </div>
          ) : showEmpty ? (
            <div className="welcome">
              <p className="eyebrow">Bonjour{user ? `, ${user.email.split('@')[0]}` : ''}</p>
              <h1>
                Que voulez-vous <span className="marker">savoir</span> aujourd'hui ?
              </h1>
              {noDocs ? (
                <div className="onboard">
                  <p className="muted">Votre bibliothèque est vide. Trois étapes pour un assistant opérationnel :</p>
                  <ol className="onboard__steps">
                    <li className="is-next">
                      <span>1</span>
                      <div>
                        <strong>Importez un PDF</strong>
                        <small>Règlement, FAQ, catalogue, procédure…</small>
                      </div>
                      <a className="btn btn--primary btn--sm" href="#/documents">
                        Importer <Icon name="arrowRight" size={15} />
                      </a>
                    </li>
                    <li>
                      <span>2</span>
                      <div>
                        <strong>Posez une question</strong>
                        <small>Réponses sourcées, page par page</small>
                      </div>
                    </li>
                    <li>
                      <span>3</span>
                      <div>
                        <strong>Intégrez le widget</strong>
                        <small>Une ligne de code sur votre site</small>
                      </div>
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="suggestions">
                    {SUGGESTIONS.map((s) => (
                      <button key={s} className="suggestion" onClick={() => send(s)}>
                        <Icon name="spark" size={16} />
                        {s}
                      </button>
                    ))}
                  </div>
                  {documents && documents.length > 0 && (
                    <div className="welcome__docs">
                      {documents.slice(0, 5).map((d) => (
                        <span key={d.id} className="doc-chip">
                          <Icon name="docs" size={14} />
                          {d.filename}
                        </span>
                      ))}
                      {documents.length > 5 && <span className="doc-chip doc-chip--more">+{documents.length - 5}</span>}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="messages">
              {messages.map((m) => (m.role === 'user' ? <UserBubble key={m.id} message={m} widget={readOnly} /> : <AssistantMessage key={m.id} message={m} />))}
              {sending && (
                <div className="msg msg--assistant">
                  <span className="msg__avatar">
                    <Icon name="book" size={16} />
                  </span>
                  <div className="typing">
                    <span className="typing__dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    Lecture de vos documents…
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="composer-wrap">
          {readOnly ? (
            <div className="readonly-note">
              <Icon name="globe" size={16} />
              Conversation d'un visiteur de votre site — lecture seule.
              <button className="link" onClick={newChat}>
                Démarrer ma propre discussion
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div className="alert alert--error composer-error" role="alert">
                  <Icon name="alert" size={16} />
                  <span>{error}</span>
                  <button className="link" onClick={() => send(draft)}>
                    Réessayer
                  </button>
                </div>
              )}
              <div className={`composer ${sending ? 'is-busy' : ''}`}>
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={draft}
                  maxLength={MAX_QUESTION}
                  placeholder={noDocs ? "Importez d'abord un document pour commencer…" : 'Posez votre question…'}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onKeyDown}
                  disabled={sending}
                  aria-label="Votre question"
                />
                <button className="composer__send" onClick={() => send(draft)} disabled={sending || draft.trim().length < 2} aria-label="Envoyer">
                  {sending ? <span className="spinner" /> : <Icon name="send" size={18} />}
                </button>
              </div>
              <div className="composer__meta">
                <span>
                  <kbd>Entrée</kbd> envoyer · <kbd>Maj</kbd>+<kbd>Entrée</kbd> nouvelle ligne
                </span>
                <span className={draft.length > MAX_QUESTION * 0.9 ? 'is-warn' : ''}>
                  {draft.length}/{MAX_QUESTION}
                </span>
              </div>
            </>
          )}
        </footer>
      </section>

      {toDelete && (
        <ConfirmModal
          title="Supprimer la conversation"
          message={
            <>
              « <strong>{toDelete.title}</strong> » et tous ses messages seront définitivement supprimés.
            </>
          }
          busy={deleting}
          onConfirm={confirmDelete}
          onClose={() => setToDelete(null)}
        />
      )}
    </div>
  )
}

function UserBubble({ message, widget }: { message: Message; widget: boolean }) {
  return (
    <div className="msg msg--user">
      <div className="bubble">
        {message.content}
        <time>
          {widget ? 'Visiteur · ' : ''}
          {clockTime(message.created_at)}
        </time>
      </div>
    </div>
  )
}

function AssistantMessage({ message }: { message: Message }) {
  const toast = useToast()
  const [active, setActive] = useState<number | null>(null)
  const notFound = message.content.includes(NOT_FOUND)
  const citedNumbers = new Set([...message.content.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))
  // Show cited passages first; uncited ones remain available but de-emphasised.
  const sources = [...message.sources].sort((a, b) => Number(citedNumbers.has(b.numero)) - Number(citedNumbers.has(a.numero)) || a.numero - b.numero)

  function copy() {
    navigator.clipboard.writeText(message.content.replace(/\[\d+\]/g, '')).then(
      () => toast('Réponse copiée'),
      () => toast('Copie impossible', 'error'),
    )
  }

  return (
    <div className={`msg msg--assistant ${notFound ? 'is-notfound' : ''}`}>
      <span className="msg__avatar">
        <Icon name="book" size={16} />
      </span>
      <div className="msg__body">
        {notFound ? (
          <div className="notfound">
            <strong>Rien trouvé dans vos documents.</strong>
            <p>L'assistant ne répond qu'à partir de votre bibliothèque. Essayez de reformuler avec d'autres mots, ou importez le document qui contient la réponse.</p>
          </div>
        ) : (
          <Answer text={message.content} activeCite={active} maxCite={message.sources.length} onCite={(n) => setActive((a) => (a === n ? null : n))} />
        )}

        {sources.length > 0 && (
          <div className="sources">
            <span className="sources__label">Sources</span>
            <div className="sources__list">
              {sources.map((s) => (
                <SourceCard key={s.numero} source={s} active={active === s.numero} cited={citedNumbers.has(s.numero)} onToggle={() => setActive((a) => (a === s.numero ? null : s.numero))} />
              ))}
            </div>
          </div>
        )}

        <div className="msg__tools">
          <time>{clockTime(message.created_at)}</time>
          {!notFound && (
            <button className="tool" onClick={copy}>
              <Icon name="copy" size={14} /> Copier
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function SourceCard({ source, active, cited, onToggle }: { source: Source; active: boolean; cited: boolean; onToggle: () => void }) {
  const pct = Math.round(Math.max(0, Math.min(1, source.score)) * 100)
  return (
    <div className={`source ${active ? 'is-open' : ''} ${cited ? '' : 'is-uncited'}`}>
      <button className="source__head" onClick={onToggle} aria-expanded={active}>
        <span className="source__num">{source.numero}</span>
        <span className="source__file">{source.filename}</span>
        <span className="source__page">p. {source.page}</span>
        <span className="source__score" title={`Pertinence ${pct} %`}>
          <i style={{ width: `${pct}%` }} />
        </span>
      </button>
      {active && <blockquote className="source__quote">« {source.extrait.trim()}… »</blockquote>}
    </div>
  )
}
