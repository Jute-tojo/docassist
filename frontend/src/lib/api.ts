// Thin client for the DocAssist FastAPI backend.

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')

const TOKEN_KEY = 'docassist.token'

export type User = {
  id: number
  email: string
  description: string
  widget_key: string
  widget_origins: string[]
  created_at: string
}

export type DocumentItem = {
  id: number
  filename: string
  nb_pages: number
  created_at: string
}

export type UploadedDocument = DocumentItem & { nb_chunks: number }

export type Chunk = {
  id: number
  position: number
  page: number
  content: string
}

export type Source = {
  numero: number
  filename: string
  page: number
  extrait: string
  score: number
}

export type Message = {
  id: number
  role: 'user' | 'assistant'
  content: string
  sources: Source[]
  created_at: string
}

export type Conversation = {
  id: string
  title: string
  source: 'app' | 'widget'
  created_at: string
  updated_at: string
}

export type ConversationDetail = Conversation & { messages: Message[] }

export type ChatResponse = {
  conversation_id: string
  found: boolean
  message: Message
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

const FIELD_LABELS: Record<string, string> = {
  email: 'Email',
  password: 'Mot de passe',
  description: 'Description',
  question: 'Question',
}

// FastAPI returns `detail` either as a string or as a list of validation errors.
function readDetail(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { loc?: string[]; msg?: string; type?: string }
    const field = first.loc?.[first.loc.length - 1] ?? ''
    const label = FIELD_LABELS[field] ?? field
    if (field === 'email') return 'Adresse email invalide.'
    if (first.type === 'string_too_short' && field === 'password') return 'Le mot de passe doit contenir au moins 8 caractères.'
    if (first.type === 'string_too_short') return `${label} : trop court.`
    if (first.type === 'string_too_long') return `${label} : trop long.`
    return `${label ? label + ' : ' : ''}${first.msg ?? 'valeur invalide.'}`
  }
  if (status === 0) return 'Impossible de joindre le serveur. Vérifiez votre connexion.'
  if (status >= 500) return 'Le serveur rencontre un problème. Réessayez dans un instant.'
  return 'Une erreur inattendue est survenue.'
}

function handleUnauthorized(status: number, path: string) {
  if (status === 401 && !path.startsWith('/auth/login')) {
    tokenStore.clear()
    window.dispatchEvent(new Event('docassist:logout'))
  }
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(API_URL + path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(0, readDetail(0, null))
  }

  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    handleUnauthorized(response.status, path)
    throw new ApiError(response.status, readDetail(response.status, data))
  }
  return data as T
}

type AuthResponse = { access_token: string; user: User }

export const api = {
  register: (email: string, password: string, description: string) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: { email, password, description } }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }),
  me: () => request<User>('/auth/me'),
  updateMe: (patch: { description?: string; widget_origins?: string[] }) =>
    request<User>('/auth/me', { method: 'PATCH', body: patch }),
  regenerateWidgetKey: () => request<User>('/auth/me/widget-key', { method: 'POST' }),
  deleteAccount: () => request<void>('/auth/me', { method: 'DELETE' }),

  listDocuments: () => request<DocumentItem[]>('/documents'),
  listChunks: (id: number) => request<Chunk[]>(`/documents/${id}/chunks`),
  deleteDocument: (id: number) => request<void>(`/documents/${id}`, { method: 'DELETE' }),

  chat: (question: string, conversationId: string | null) =>
    request<ChatResponse>('/chat', {
      method: 'POST',
      body: { question, conversation_id: conversationId ?? undefined },
    }),
  listConversations: () => request<Conversation[]>('/conversations?limit=200'),
  getConversation: (id: string) => request<ConversationDetail>(`/conversations/${id}`),
  deleteConversation: (id: string) => request<void>(`/conversations/${id}`, { method: 'DELETE' }),
}

// Upload with XHR because fetch cannot report upload progress.
export function uploadDocument(
  file: File,
  onProgress: (ratio: number) => void,
): Promise<UploadedDocument> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', API_URL + '/documents')
    const token = tokenStore.get()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    xhr.onload = () => {
      let data: unknown = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        /* non-JSON response */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as UploadedDocument)
      else {
        handleUnauthorized(xhr.status, '/documents')
        reject(new ApiError(xhr.status, readDetail(xhr.status, data)))
      }
    }
    xhr.onerror = () => reject(new ApiError(0, readDetail(0, null)))
    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  })
}
