import { decodeHTML } from 'entities'

/** Sans accents, en minuscules (même fonction pour l'index de recherche et pour la requête). */
export function norm(s: string): string {
  return s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export const decodeEntities = (s: string): string => decodeHTML(s)

/** Texte brut depuis un nœud RSS (CDATA ou échappé). */
export function plain(raw: string | null | undefined): string {
  raw ??= ''
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw)
  let html = cdata ? cdata[1]! : decodeEntities(raw)
  html = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  return decodeEntities(html).replace(/\s+/g, ' ').trim()
}

export function excerpt(text: string, max = 220): string {
  const chars = [...text]
  if (chars.length <= max) return text
  const cut = chars.slice(0, max).join('').replace(/\s+\S*$/, '')
  return cut.replace(/[.,;:!\s]+$/, '') + '…'
}

export function xmlTag(xml: string, name: string): string | null {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(xml)
  return m ? m[1]! : null
}
