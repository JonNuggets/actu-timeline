import { canAdd, fail, sameOriginJson } from '../lib/guard'
import { setEnabled, UserError } from '../lib/store'

export default defineEventHandler(async (event) => {
  if (!canAdd(event) || !sameOriginJson(event)) return fail(event, 403, 'Modification non autorisée depuis cette connexion.')
  const body = await readBody<{ enabled?: unknown }>(event).catch(() => null)
  if (!body || typeof body !== 'object') return fail(event, 400, 'Requête invalide.')
  try {
    setEnabled(Array.isArray(body.enabled) ? body.enabled : [])
    return { ok: true }
  } catch (e) {
    if (e instanceof UserError) return fail(event, 422, e.message)
    throw e
  }
})
