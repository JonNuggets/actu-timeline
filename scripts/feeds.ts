// Gestion des médias suivis (la page web propose aussi un bouton « Ajouter un média »).
//   npm run feeds -- list
//   npm run feeds -- add <url du site ou du flux> [--name="Mon média"]
//   npm run feeds -- remove <id> [--keep-articles]
import { dbSources } from '../server/lib/db'
import { addSource } from '../server/lib/discovery'
import { removeSource, UserError } from '../server/lib/store'

const [cmd = 'help', ...args] = process.argv.slice(2)
const positional = args.filter(a => !a.startsWith('--'))
const option = (name: string) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3)

function fail(msg: string): never {
  console.error(`Erreur : ${msg}`)
  process.exit(1)
}

switch (cmd) {
  case 'list':
    for (const s of dbSources()) {
      console.log(`${s.id.padEnd(12)} ${s.name.padEnd(22)} ${s.rss}${s.wp ? '  [archives WordPress]' : ''}`)
    }
    break

  case 'add': {
    const input = positional[0] ?? fail('indiquez l\'adresse du site : npm run feeds -- add https://exemple.com')
    console.log('Recherche du flux…')
    try {
      const r = await addSource(input, option('name'))
      const s = r.source
      console.log(`Ajouté : ${s.name} (id « ${s.id} »)`)
      console.log(`  flux      : ${s.rss} (${r.imported} articles importés)`)
      console.log(`  archives  : ${s.wp ? 'API WordPress détectée, les mois passés se chargent à la demande' : 'RSS seulement, l\'historique se constitue au fil du temps'}`)
      if (s.noExcerpt) console.log('  résumés   : absents du flux, seuls les titres seront affichés')
    } catch (e) {
      fail(e instanceof UserError ? e.message : String(e))
    }
    break
  }

  case 'remove': {
    const id = positional[0] ?? fail('indiquez l\'id : npm run feeds -- remove <id> (voir « list »)')
    if (!dbSources().some(s => s.id === id)) fail(`id « ${id} » inconnu (voir « npm run feeds -- list »).`)
    const n = removeSource(id, args.includes('--keep-articles'))
    if (n) console.log(`${n} articles supprimés de la base.`)
    console.log(`Média « ${id} » retiré.`)
    break
  }

  default:
    console.log('Usage :\n  npm run feeds -- list\n  npm run feeds -- add <url du site ou du flux> [--name="Mon média"]\n  npm run feeds -- remove <id> [--keep-articles]')
}
