import { useState, type FormEvent } from 'react'
import { Icon, Logo } from '../components/Icon'
import { useAuth } from '../lib/contexts'
import { navigate } from '../lib/router'

function passwordScore(pw: string): { score: number; label: string } {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++
  const labels = ['Trop court', 'Faible', 'Correct', 'Solide', 'Excellent']
  return { score: pw.length < 8 ? 0 : Math.max(1, score), label: labels[pw.length < 8 ? 0 : Math.max(1, score)] }
}

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [description, setDescription] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isRegister = mode === 'register'
  const strength = passwordScore(password)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (isRegister && password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.')
      return
    }
    setBusy(true)
    try {
      if (isRegister) {
        await register(email.trim(), password, description)
        navigate('/documents')
      } else {
        await login(email.trim(), password)
        navigate('/chat')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.')
    } finally {
      setBusy(false)
    }
  }

  function switchMode() {
    setError(null)
    navigate(isRegister ? '/login' : '/register')
  }

  return (
    <div className="auth">
      <section className="auth__story" aria-hidden="true">
        <div className="auth__brand">
          <Logo size={38} />
          <span>
            Doc<em>Assist</em>
          </span>
        </div>

        <h1 className="auth__headline">
          Vos documents ont <span className="marker">enfin</span> la parole.
        </h1>
        <p className="auth__lede">
          Importez vos PDF, posez vos questions, obtenez des réponses sourcées — puis offrez le même assistant aux
          visiteurs de votre site.
        </p>

        <div className="demo">
          <div className="demo__page">
            <div className="demo__tab"><span>Fiche n° 0427</span><span>reglement-interieur.pdf · p. 4</span></div>
            <div className="demo__lines">
              <i />
              <i />
              <i className="is-hl" />
              <i />
              <i className="short" />
            </div>
          </div>
          <div className="demo__chat">
            <div className="demo__q">Combien de jours de congés pour les cadres ?</div>
            <div className="demo__a">
              Les cadres disposent de <strong>27 jours ouvrés</strong> par an
              <span className="cite cite--static">1</span>
            </div>
          </div>
        </div>

        <ul className="auth__points">
          <li>
            <span>01</span>Réponses uniquement tirées de vos documents
          </li>
          <li>
            <span>02</span>Chaque phrase renvoie à sa source et sa page
          </li>
          <li>
            <span>03</span>Un widget à coller sur n'importe quel site
          </li>
        </ul>
      </section>

      <section className="auth__panel">
        <form className="auth__form" onSubmit={onSubmit} noValidate>
          <div className="auth__switch" role="tablist">
            <button type="button" role="tab" aria-selected={!isRegister} className={!isRegister ? 'is-on' : ''} onClick={() => isRegister && switchMode()}>
              Connexion
            </button>
            <button type="button" role="tab" aria-selected={isRegister} className={isRegister ? 'is-on' : ''} onClick={() => !isRegister && switchMode()}>
              Inscription
            </button>
          </div>

          <h2>{isRegister ? 'Créez votre assistant' : 'Bon retour parmi nous'}</h2>
          <p className="muted">
            {isRegister
              ? 'Deux minutes suffisent. Aucune carte bancaire.'
              : 'Connectez-vous pour retrouver vos documents et discussions.'}
          </p>

          {error && (
            <div className="alert alert--error" role="alert">
              <Icon name="alert" size={16} />
              {error}
            </div>
          )}

          <label className="field">
            <span className="field__label">Email</span>
            <input
              type="email"
              autoComplete="email"
              placeholder="vous@entreprise.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </label>

          <label className="field">
            <span className="field__label">
              Mot de passe
              {isRegister && <small>8 caractères minimum</small>}
            </span>
            <span className="field__wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="field__eye"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
              </button>
            </span>
            {isRegister && password && (
              <span className={`strength strength--${strength.score}`}>
                <span className="strength__bars">
                  {[1, 2, 3, 4].map((n) => (
                    <i key={n} className={n <= strength.score ? 'on' : ''} />
                  ))}
                </span>
                {strength.label}
              </span>
            )}
          </label>

          {isRegister && (
            <label className="field">
              <span className="field__label">
                Présentez votre assistant <small>optionnel</small>
              </span>
              <textarea
                rows={3}
                maxLength={2000}
                placeholder="Ex. : Assistant RH de la société Atlas. Répond aux salariés sur les congés, la mutuelle et le télétravail, sur un ton chaleureux."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <span className="field__hint">Définit le ton et le contexte. Modifiable plus tard.</span>
            </label>
          )}

          <button className="btn btn--primary btn--block" type="submit" disabled={busy || !email || !password}>
            {busy && <span className="spinner" />}
            {isRegister ? 'Créer mon compte' : 'Se connecter'}
            {!busy && <Icon name="arrowRight" size={17} />}
          </button>

          <p className="auth__alt">
            {isRegister ? 'Déjà un compte ?' : 'Pas encore de compte ?'}{' '}
            <button type="button" className="link" onClick={switchMode}>
              {isRegister ? 'Se connecter' : 'Créer un compte'}
            </button>
          </p>
        </form>
      </section>
    </div>
  )
}
