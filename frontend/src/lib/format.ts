const DAY = 86_400_000

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function relativeTime(iso: string): string {
  const date = new Date(iso)
  const diff = Date.now() - date.getTime()
  if (diff < 60_000) return "à l'instant"
  if (diff < 3_600_000) return `il y a ${Math.floor(diff / 60_000)} min`
  if (diff < DAY && startOfDay(date) === startOfDay(new Date())) {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  }
  if (diff < 7 * DAY) return date.toLocaleDateString('fr-FR', { weekday: 'short' })
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function dateGroup(iso: string): string {
  const today = startOfDay(new Date())
  const day = startOfDay(new Date(iso))
  if (day === today) return "Aujourd'hui"
  if (day === today - DAY) return 'Hier'
  if (today - day < 7 * DAY) return '7 derniers jours'
  if (today - day < 30 * DAY) return 'Ce mois-ci'
  return 'Plus ancien'
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`
}

export function plural(n: number, word: string, pluralWord = word + 's') {
  return `${n} ${n > 1 ? pluralWord : word}`
}
