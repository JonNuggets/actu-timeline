import { addSource } from '../lib/discovery'
import { canAdd, fail, sameOriginJson } from '../lib/guard'
import { UserError } from '../lib/store'

export default defineEventHandler(async (event) => {
  if (!canAdd(event) || !sameOriginJson(event)) return fail(event, 403, 'Modification non autorisée depuis cette connexion.')
  const body = await readBody<{ url?: unknown, name?: unknown }>(event).catch(() => null)
  if (!body || typeof body !== 'object') return fail(event, 400, 'Requête invalide.')
  try {
    const r = await addSource(String(body.url ?? ''), String(body.name ?? ''))
    setResponseStatus(event, 201)
    return { source: { id: r.source.id, name: r.source.name }, imported: r.imported }
  } catch (e) {
    if (e instanceof UserError) return fail(event, 422, e.message)
    throw e
  }
})
