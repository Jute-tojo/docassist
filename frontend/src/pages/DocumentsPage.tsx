import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Icon } from '../components/Icon'
import { ConfirmModal, Modal } from '../components/Modal'
import { api, uploadDocument, type Chunk, type DocumentItem } from '../lib/api'
import { useToast } from '../lib/contexts'
import { fileSize, longDate, plural, relativeTime } from '../lib/format'

const MAX_SIZE = 10 * 1024 * 1024

type UploadItem = {
  key: string
  file: File
  status: 'queued' | 'uploading' | 'indexing' | 'done' | 'error'
  progress: number
  message?: string
}

export function DocumentsPage() {
  const toast = useToast()
  const [docs, setDocs] = useState<DocumentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploads, setUploads] = useState<UploadItem[]>([])
  const [dragging, setDragging] = useState(false)
  const [query, setQuery] = useState('')
  const [toDelete, setToDelete] = useState<DocumentItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [preview, setPreview] = useState<DocumentItem | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const running = useRef(false)
  const queue = useRef<UploadItem[]>([])
  const dragDepth = useRef(0)

  useEffect(() => {
    api
      .listDocuments()
      .then(setDocs)
      .catch((e) => toast(e.message, 'error'))
      .finally(() => setLoading(false))
  }, [toast])

  const patch = (key: string, values: Partial<UploadItem>) =>
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...values } : u)))

  // Files are sent one at a time: indexing is heavy server-side and order stays predictable.
  const processQueue = useCallback(
    async (items: UploadItem[]) => {
      queue.current.push(...items)
      if (running.current) return
      running.current = true
      while (queue.current.length) {
        const item = queue.current.shift()!
        patch(item.key, { status: 'uploading' })
        try {
          const doc = await uploadDocument(item.file, (ratio) => {
            patch(item.key, { progress: ratio, status: ratio >= 1 ? 'indexing' : 'uploading' })
          })
          patch(item.key, { status: 'done', progress: 1, message: `${plural(doc.nb_pages, 'page')} · ${plural(doc.nb_chunks, 'passage')} indexés` })
          setDocs((list) => [doc, ...list])
        } catch (e) {
          patch(item.key, { status: 'error', message: e instanceof Error ? e.message : 'Échec' })
        }
      }
      running.current = false
    },
    [],
  )

  function addFiles(files: FileList | File[]) {
    const accepted: UploadItem[] = []
    const rejected: UploadItem[] = []
    for (const file of Array.from(files)) {
      const item: UploadItem = { key: `${file.name}-${file.size}-${Math.random()}`, file, status: 'queued', progress: 0 }
      if (!file.name.toLowerCase().endsWith('.pdf')) rejected.push({ ...item, status: 'error', message: 'Seuls les PDF sont acceptés.' })
      else if (file.size > MAX_SIZE) rejected.push({ ...item, status: 'error', message: 'Le fichier dépasse 10 Mo.' })
      else accepted.push(item)
    }
    setUploads((list) => [...accepted, ...rejected, ...list.filter((u) => u.status !== 'done')])
    if (accepted.length) processQueue(accepted)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files)
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await api.deleteDocument(toDelete.id)
      setDocs((list) => list.filter((d) => d.id !== toDelete.id))
      toast('Document retiré de la bibliothèque')
      setToDelete(null)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Suppression impossible', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? docs.filter((d) => d.filename.toLowerCase().includes(q)) : docs
  }, [docs, query])

  const totalPages = docs.reduce((sum, d) => sum + d.nb_pages, 0)
  const busy = uploads.some((u) => u.status === 'uploading' || u.status === 'indexing' || u.status === 'queued')

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <p className="eyebrow">Bibliothèque</p>
          <h1>
            Ce que votre assistant <span className="marker">sait</span>.
          </h1>
          <p className="muted">Chaque PDF importé est découpé en passages et indexé. L'assistant ne répond qu'à partir de ces contenus.</p>
        </div>
        <div className="stats">
          <div className="stat">
            <strong>{docs.length}</strong>
            <span>documents</span>
          </div>
          <div className="stat">
            <strong>{totalPages}</strong>
            <span>pages</span>
          </div>
        </div>
      </header>

      <div
        className={`dropzone ${dragging ? 'is-drag' : ''}`}
        onDragEnter={(e) => {
          e.preventDefault()
          dragDepth.current++
          setDragging(true)
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          dragDepth.current--
          if (dragDepth.current <= 0) setDragging(false)
        }}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <div className="dropzone__art" aria-hidden="true">
          <span className="sheet sheet--1" />
          <span className="sheet sheet--2" />
          <span className="sheet sheet--3">
            <Icon name="upload" size={22} />
          </span>
        </div>
        <div className="dropzone__text">
          <strong>{dragging ? 'Déposez pour importer' : 'Glissez vos PDF ici'}</strong>
          <span>
            ou <u>parcourez vos fichiers</u> · plusieurs à la fois · 10 Mo max par fichier
          </span>
        </div>
      </div>

      {uploads.length > 0 && (
        <div className="uploads">
          <div className="uploads__head">
            <span>{busy ? 'Import en cours…' : 'Imports terminés'}</span>
            {!busy && (
              <button className="link" onClick={() => setUploads([])}>
                Effacer
              </button>
            )}
          </div>
          {uploads.map((u) => (
            <div key={u.key} className={`upload upload--${u.status}`}>
              <span className="upload__icon">
                {u.status === 'done' ? <Icon name="check" size={16} /> : u.status === 'error' ? <Icon name="alert" size={16} /> : <Icon name="docs" size={16} />}
              </span>
              <div className="upload__main">
                <div className="upload__row">
                  <span className="upload__name">{u.file.name}</span>
                  <span className="upload__size">{fileSize(u.file.size)}</span>
                </div>
                <div className="upload__status">
                  {u.status === 'queued' && 'En attente…'}
                  {u.status === 'uploading' && `Envoi · ${Math.round(u.progress * 100)} %`}
                  {u.status === 'indexing' && 'Lecture et indexation des passages…'}
                  {(u.status === 'done' || u.status === 'error') && u.message}
                </div>
                {(u.status === 'uploading' || u.status === 'indexing') && (
                  <div className={`progress ${u.status === 'indexing' ? 'is-indeterminate' : ''}`}>
                    <i style={{ width: `${Math.round(u.progress * 100)}%` }} />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="library">
        <div className="library__bar">
          <h3>Vos documents</h3>
          {docs.length > 3 && (
            <label className="search search--inline">
              <Icon name="search" size={16} />
              <input placeholder="Filtrer…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          )}
        </div>

        {loading ? (
          <div className="doc-grid">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton skeleton--card" />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <div className="empty">
            <Icon name="book" size={26} />
            <strong>Aucun document pour l'instant</strong>
            <span>Commencez par un règlement, une FAQ ou un guide produit : l'assistant pourra y répondre en quelques secondes.</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty empty--small">Aucun document ne correspond à « {query} ».</div>
        ) : (
          <div className="doc-grid">
            {filtered.map((d) => (
              <article key={d.id} className="doc-card">
                <div className="doc-card__thumb" aria-hidden="true">
                  <span>PDF</span>
                  <i />
                  <i />
                  <i />
                </div>
                <div className="doc-card__info">
                  <span className="doc-card__ref">N° {String(d.id).padStart(4, '0')}</span>
                  <h4 title={d.filename}>{d.filename}</h4>
                  <span className="muted" title={longDate(d.created_at)}>
                    {plural(d.nb_pages, 'page')} · ajouté {relativeTime(d.created_at)}
                  </span>
                </div>
                <div className="doc-card__actions">
                  <button className="btn btn--ghost btn--sm" onClick={() => setPreview(d)}>
                    <Icon name="layers" size={15} /> Passages
                  </button>
                  <button className="icon-btn" onClick={() => setToDelete(d)} aria-label={`Supprimer ${d.filename}`}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {toDelete && (
        <ConfirmModal
          title="Retirer ce document ?"
          message={
            <>
              <strong>{toDelete.filename}</strong> et ses passages indexés seront supprimés. L'assistant ne pourra plus s'en servir pour répondre.
            </>
          }
          confirmLabel="Retirer"
          busy={deleting}
          onConfirm={confirmDelete}
          onClose={() => setToDelete(null)}
        />
      )}

      {preview && <ChunksModal doc={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}

function ChunksModal({ doc, onClose }: { doc: DocumentItem; onClose: () => void }) {
  const [chunks, setChunks] = useState<Chunk[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.listChunks(doc.id).then(setChunks, (e) => setError(e.message))
  }, [doc.id])

  return (
    <Modal title={doc.filename} onClose={onClose} wide>
      <p className="muted chunks__intro">
        Voici comment l'assistant « lit » ce document : {chunks ? plural(chunks.length, 'passage') : '…'} indexés. Ce sont ces extraits qui sont cités dans les réponses.
      </p>
      {error && <div className="alert alert--error">{error}</div>}
      {!chunks && !error && <div className="skeleton skeleton--card" />}
      <div className="chunks">
        {chunks?.map((c) => (
          <div key={c.id} className="chunk">
            <div className="chunk__meta">
              <span>#{c.position + 1}</span>
              <span>page {c.page}</span>
            </div>
            <p>{c.content}</p>
          </div>
        ))}
      </div>
    </Modal>
  )
}
