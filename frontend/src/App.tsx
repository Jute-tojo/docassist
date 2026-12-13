import { useEffect } from 'react'
import { AuthProvider, ToastProvider } from './components/Providers'
import { Shell } from './components/Shell'
import { Logo } from './components/Icon'
import { useAuth } from './lib/contexts'
import { navigate, useRoute } from './lib/router'
import { AuthPage } from './pages/AuthPage'
import { ChatPage } from './pages/ChatPage'
import { DocumentsPage } from './pages/DocumentsPage'
import { IntegrationPage } from './pages/IntegrationPage'
import { AccountPage } from './pages/AccountPage'

const APP_PAGES = ['chat', 'documents', 'integration', 'account']

function Router() {
  const { user, loading } = useAuth()
  const [page = '', param] = useRoute()
  const isAuthPage = page === 'login' || page === 'register'

  useEffect(() => {
    if (loading) return
    if (!user && !isAuthPage) navigate('/login')
    else if (user && (isAuthPage || !APP_PAGES.includes(page))) navigate('/chat')
  }, [user, loading, page, isAuthPage])

  if (loading) {
    return (
      <div className="boot">
        <Logo size={44} />
        <span className="spinner spinner--dark" />
      </div>
    )
  }

  if (!user) return <AuthPage mode={page === 'register' ? 'register' : 'login'} />

  return (
    <Shell page={page}>
      {page === 'documents' && <DocumentsPage />}
      {page === 'integration' && <IntegrationPage />}
      {page === 'account' && <AccountPage />}
      {(page === 'chat' || !APP_PAGES.includes(page)) && <ChatPage conversationId={param ?? null} />}
    </Shell>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Router />
      </AuthProvider>
    </ToastProvider>
  )
}
