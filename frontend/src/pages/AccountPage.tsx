import { useState } from 'react'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { api } from '../lib/api'
import { useAuth, useToast } from '../lib/contexts'
import { longDate } from '../lib/format'

const MAX_DESCRIPTION = 2000

export function AccountPage() {
  const { user, setUser, logout } = useAuth()
  const toast = useToast()
  const [description, setDescription] = useState(user?.description ?? '')
  const [saving, setSaving] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)

  if (!user) return null
  const dirty = description.trim() !== user.description

  async function save() {
    setSaving(true)
    try {
      const updated = await api.updateMe({ description })
      setUser(updated)
      setDescription(updated.description)
      toast('Présentation enregistrée')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Enregistrement impossible', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function deleteAccount() {
    setDeleting(true)
    try {
      await api.deleteAccount()
      logout()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Suppression impossible', 'error')
      setDeleting(false)
    }
  }

  return (
    <div className="page page--narrow">
      <header className="page__head">
        <div>
          <p className="eyebrow">Compte</p>
          <h1>
            Réglages & <span className="marker">personnalité</span>.
          </h1>
        </div>
      </header>

      <section className="card profile">
        <span className="avatar avatar--lg">{user.email.charAt(0).toUpperCase()}</span>
        <div>
          <strong>{user.email}</strong>
          <span className="muted">Membre depuis le {longDate(user.created_at)}</span>
        </div>
        <button className="btn btn--ghost btn--sm profile__logout" onClick={logout}>
          <Icon name="logout" size={15} /> Déconnexion
        </button>
      </section>

      <section className="card">
        <div className="card__head">
          <div>
            <h3>Présentation de l'assistant</h3>
            <p className="muted">
              Le rôle, le public et le ton de votre assistant. Elle s'applique au dashboard et au widget. Elle guide la façon de répondre — jamais le contenu, qui vient toujours de vos documents.
            </p>
          </div>
        </div>
        <label className="field">
          <textarea
            rows={6}
            maxLength={MAX_DESCRIPTION}
            value={description}
            placeholder="Ex. : Tu es l'assistant du service client de Maison Lune, boutique de literie. Tu t'adresses à des particuliers, avec un ton chaleureux et concis. Tu vouvoies."
            onChange={(e) => setDescription(e.target.value)}
          />
          <span className="field__hint field__hint--split">
            <span>Astuce : précisez à qui il parle et comment (tutoiement, longueur, ton).</span>
            <span className={description.length > MAX_DESCRIPTION * 0.9 ? 'is-warn' : ''}>
              {description.length}/{MAX_DESCRIPTION}
            </span>
          </span>
        </label>
        <div className="row-actions">
          {dirty && (
            <button className="btn btn--ghost btn--sm" onClick={() => setDescription(user.description)}>
              Annuler
            </button>
          )}
          <button className="btn btn--primary btn--sm" disabled={!dirty || saving} onClick={save}>
            {saving && <span className="spinner" />}
            Enregistrer
          </button>
        </div>
      </section>

      <section className="card card--danger">
        <div className="card__head">
          <div>
            <h3>Supprimer le compte</h3>
            <p className="muted">Documents, passages indexés, conversations et widget : tout sera effacé définitivement.</p>
          </div>
          <button className="btn btn--danger-ghost btn--sm" onClick={() => setDeleteOpen(true)}>
            <Icon name="trash" size={15} /> Supprimer
          </button>
        </div>
      </section>

      {deleteOpen && (
        <Modal title="Supprimer définitivement le compte" onClose={() => !deleting && setDeleteOpen(false)}>
          <p className="muted">
            Cette action est irréversible. Le widget cessera de fonctionner sur tous vos sites. Pour confirmer, tapez votre email : <strong>{user.email}</strong>
          </p>
          <label className="field">
            <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={user.email} autoFocus />
          </label>
          <footer className="modal__foot">
            <button className="btn btn--ghost" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Annuler
            </button>
            <button className="btn btn--danger" disabled={confirmText.trim().toLowerCase() !== user.email || deleting} onClick={deleteAccount}>
              {deleting && <span className="spinner" />}
              Supprimer mon compte
            </button>
          </footer>
        </Modal>
      )}
    </div>
  )
}
