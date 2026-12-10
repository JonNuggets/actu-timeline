import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Source } from '../../shared/types'

export const DB_FILE = process.env.ACTU_DB || resolve(process.cwd(), 'data/actu.db')
const LEGACY_SOURCES_FILE = resolve(dirname(DB_FILE), '../sources.json')

let instance: DatabaseSync | null = null

/** Connexion SQLite unique (crée le fichier et le schéma au premier appel). Même schéma que l'ancienne version PHP. */
export function db(): DatabaseSync {
  if (instance) return instance
  mkdirSync(dirname(DB_FILE), { recursive: true })
  const d = new DatabaseSync(DB_FILE)
  d.exec('PRAGMA busy_timeout = 8000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;')
  d.exec(`
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY, source TEXT NOT NULL, title TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '',
      published TEXT NOT NULL, day TEXT NOT NULL, search TEXT NOT NULL, added_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS articles_day ON articles (day);
    CREATE INDEX IF NOT EXISTS articles_published ON articles (published DESC);
    CREATE TABLE IF NOT EXISTS synced (key TEXT PRIMARY KEY, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS counts (key TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL, rss TEXT NOT NULL,
      wp TEXT,                                  -- API WordPress (archives par mois), sinon NULL
      no_excerpt INTEGER NOT NULL DEFAULT 0,    -- 1 : le flux n'a pas de résumé exploitable
      color INTEGER NOT NULL DEFAULT 0,         -- index dans la palette du CSS
      position INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1        -- 0 : média masqué (ni listé ni compté)
    );
  `)
  const cols = (d.prepare('PRAGMA table_info(sources)').all() as { name: string }[]).map(c => c.name)
  if (!cols.includes('enabled')) d.exec('ALTER TABLE sources ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1')
  instance = d
  seedSources(d)
  return d
}

/** Première utilisation : reprend l'ancien sources.json s'il existe. */
function seedSources(d: DatabaseSync) {
  const n = (d.prepare('SELECT COUNT(*) AS n FROM sources').get() as { n: number }).n
  if (n > 0 || !existsSync(LEGACY_SOURCES_FILE)) return
  const list = JSON.parse(readFileSync(LEGACY_SOURCES_FILE, 'utf8')) as Partial<Source>[]
  if (!Array.isArray(list)) return
  const st = d.prepare('INSERT OR IGNORE INTO sources (id, name, site, rss, wp, no_excerpt, color, position) VALUES (?,?,?,?,?,?,?,?)')
  list.forEach((s, i) => st.run(s.id!, s.name!, s.site!, s.rss!, s.wp ?? null, s.noExcerpt ? 1 : 0, s.color ?? i, i))
  renameSync(LEGACY_SOURCES_FILE, LEGACY_SOURCES_FILE + '.migrated')
}

interface SourceRow { id: string, name: string, site: string, rss: string, wp: string | null, no_excerpt: number, color: number, enabled: number }

/** Médias suivis, dans l'ordre d'ajout. */
export function dbSources(): Source[] {
  const rows = db().prepare('SELECT * FROM sources ORDER BY position, rowid').all() as unknown as SourceRow[]
  return rows.map((r) => {
    const s: Source = { id: r.id, name: r.name, site: r.site, rss: r.rss, color: Number(r.color), enabled: !!r.enabled }
    if (r.wp !== null) s.wp = r.wp
    if (r.no_excerpt) s.noExcerpt = true
    return s
  })
}

/** Médias affichés (cochés dans la fenêtre « Ajouter un média »). */
export function enabledSources(): Source[] {
  return dbSources().filter(s => s.enabled)
}
