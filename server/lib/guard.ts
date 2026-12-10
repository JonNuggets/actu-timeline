import type { H3Event } from 'h3'
import { getRequestHeader, getRequestIP, setResponseStatus } from 'h3'

/** L'ajout et le choix des médias ne sont permis que depuis la machine locale. */
export function canAdd(event: H3Event): boolean {
  // En production on se fie à l'adresse de la connexion. Le serveur de dev passe par un proxy interne : l'adresse est alors dans X-Forwarded-For.
  const ip = event.node.req.socket.remoteAddress ?? (import.meta.dev ? getRequestIP(event, { xForwardedFor: true }) : '') ?? ''
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip)
}

/** Requête émise par notre propre page (même hôte, corps JSON) : écarte les envois depuis un autre site. */
export function sameOriginJson(event: H3Event): boolean {
  const origin = getRequestHeader(event, 'origin')
  if (!origin) return false
  let host = ''
  try { host = new URL(origin).host } catch { return false }
  return host.toLowerCase() === (getRequestHeader(event, 'host') ?? '').toLowerCase()
    && (getRequestHeader(event, 'content-type') ?? '').toLowerCase().startsWith('application/json')
}

/** Réponse d'erreur JSON `{ error }` avec le code HTTP donné. */
export function fail(event: H3Event, status: number, error: string): { error: string } {
  setResponseStatus(event, status)
  return { error }
}
