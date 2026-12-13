import { useEffect, useState } from 'react'

// Minimal hash router: #/chat/abc -> ['chat', 'abc']. Works on any static host without rewrites.
function readHash(): string[] {
  return window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
}

export function useRoute(): string[] {
  const [route, setRoute] = useState(readHash)
  useEffect(() => {
    const onChange = () => setRoute(readHash())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export function navigate(path: string) {
  const target = '#' + (path.startsWith('/') ? path : '/' + path)
  if (window.location.hash !== target) window.location.hash = target
}
