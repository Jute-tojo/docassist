import type { ReactNode } from 'react'
import { useAuth } from '../lib/contexts'
import { Icon, Logo, type IconName } from './Icon'

const NAV: { id: string; label: string; icon: IconName; hint: string }[] = [
  { id: 'chat', label: 'Discussions', icon: 'chat', hint: 'Interroger vos documents' },
  { id: 'documents', label: 'Bibliothèque', icon: 'docs', hint: 'Importer des PDF' },
  { id: 'integration', label: 'Widget', icon: 'code', hint: 'Intégrer à un site' },
  { id: 'account', label: 'Compte', icon: 'user', hint: 'Profil & assistant' },
]

export function Shell({ page, children }: { page: string; children: ReactNode }) {
  const { user, logout } = useAuth()
  const initial = user?.email.charAt(0).toUpperCase() ?? '?'

  return (
    <div className="shell">
      <aside className="rail">
        <a href="#/chat" className="rail__brand" aria-label="DocAssist">
          <Logo />
          <span className="rail__name">
            Doc<em>Assist</em>
          </span>
        </a>

        <nav className="rail__nav">
          {NAV.map((item, i) => (
            <a
              key={item.id}
              href={`#/${item.id}`}
              className={`rail__link ${page === item.id ? 'is-active' : ''}`}
              aria-current={page === item.id ? 'page' : undefined}
            >
              <span className="rail__index">0{i + 1}</span>
              <Icon name={item.icon} />
              <span className="rail__text">
                <span>{item.label}</span>
                <small>{item.hint}</small>
              </span>
            </a>
          ))}
        </nav>

        <div className="rail__foot">
          <div className="rail__user">
            <span className="avatar">{initial}</span>
            <span className="rail__email" title={user?.email}>
              {user?.email}
            </span>
          </div>
          <button className="icon-btn" onClick={logout} title="Se déconnecter" aria-label="Se déconnecter">
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <main className="stage">{children}</main>
    </div>
  )
}
