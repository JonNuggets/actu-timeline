# Actualités Timeline

Une frise chronologique de l'actualité gabonaise. Les articles de plusieurs médias sont regroupés au même endroit,
classés par année, par mois puis par jour, avec une recherche dans toutes les archives.

![Maquette](base/Archives%202026%20_%20Actualit%C3%A9s%20d%E2%80%99avril.png)

## Fonctionnalités

- **Archives par année et par mois** : colonne de navigation avec le nombre d'articles de chaque mois.
- **Frise par jour** : les articles sont groupés par jour, à l'heure de Libreville (UTC+1).
- **Défilement infini** : 20 articles par page, paginés côté serveur dans la base.
- **Filtre par média** et **recherche** dans tout l'historique (sans tenir compte des accents ni de la casse).
- **Ajout de médias** depuis l'interface ou en ligne de commande : le flux RSS est détecté automatiquement.
- **Mode jour / nuit**, qui suit le thème du système par défaut.

## Stack

- [Nuxt 4](https://nuxt.com) (Vue 3) et TypeScript
- Serveur Nitro (routes dans `server/api`)
- SQLite via le module `node:sqlite` intégré à Node : aucune dépendance native à compiler

## Démarrage

Prérequis : **Node 22.13 ou plus**.

```bash
npm install
npm run dev
```

L'application est disponible sur http://localhost:3000.

Pour la production :

```bash
npm run build
npm start        # PORT=3000 par défaut
```

> Node affiche un avertissement « SQLite is an experimental feature » au démarrage : il est sans conséquence.

### Configuration

| Variable | Rôle | Défaut |
|---|---|---|
| `ACTU_DB` | chemin du fichier SQLite | `data/actu.db` |
| `PORT` | port du serveur en production | `3000` |

La base est créée au premier lancement. Les médias suivis par défaut sont ceux de la table `sources` ;
on les gère depuis l'interface ou avec la commande `feeds` (voir plus bas).

## Comment ça marche

Les sites de presse n'autorisent pas les appels depuis un navigateur (CORS). Le serveur récupère donc les articles
et les sert au front en JSON.

| Source | Articles récents | Archives |
|---|---|---|
| Média avec API WordPress | flux RSS | API WordPress, importée à la demande |
| Média avec RSS seulement | flux RSS | s'accumulent au fil des rafraîchissements |

- **Pas de tâche de fond.** Les flux RSS sont relus quand une requête arrive, si le dernier import date de plus de 15 minutes.
- **Import progressif d'un mois.** À la première ouverture d'un mois, seuls les 21 articles les plus récents de chaque média
  sont demandés (en parallèle), et le total vient de l'en-tête `X-WP-Total`. Le reste du mois est importé au premier
  défilement. Ensuite, tout est lu depuis SQLite.
- **Pas de doublons.** Les articles sont dédoublonnés par URL.
- **Limite des RSS.** Un flux ne contient que les derniers articles (une dizaine pour certains médias) : sans API WordPress,
  l'historique n'existe que depuis le premier lancement.

## Gérer les médias

**Depuis l'interface** : le bouton « Ajouter un média » prend un nom et l'adresse du site. La liste « Médias affichés »
masque un média de la frise, des filtres, de la recherche et des compteurs ; ses articles restent en base.
Au moins un média doit rester affiché.

Ces actions ne sont acceptées que depuis la machine qui héberge le serveur (connexion locale, requête JSON émise
par la page elle-même). Sur un serveur distant, le bouton n'apparaît pas.

**En ligne de commande** :

```bash
npm run feeds -- list
npm run feeds -- add https://monmedia.com --name="Mon média"
npm run feeds -- remove <id> --keep-articles
```

`add` accepte l'adresse du site ou celle du flux (RSS ou Atom), détecte l'API WordPress si elle existe et importe les
articles du flux. `remove` supprime aussi les articles du média, sauf avec `--keep-articles`.

## API

| Route | Description |
|---|---|
| `GET /api/config` | médias, années disponibles, mois courant |
| `GET /api/months?year=2026` | nombre d'articles par mois |
| `GET /api/articles?year=2026&month=4` | articles d'un mois (sans `month` : toute l'année) |
| `GET /api/articles?q=mot` | recherche dans toutes les archives |
| `POST /api/add-source` | ajoute un média `{ name, url }` (local seulement) |
| `POST /api/set-enabled` | choisit les médias affichés `{ enabled: [ids] }` (local seulement) |

`/api/articles` accepte aussi `media=<id>` et `offset=N`. La réponse est de la forme
`{ items, hasMore, total, counts }` : 20 articles par page, `counts` donne le nombre d'articles par média pour les filtres.

## Structure

```
app/                  front Vue : app.vue, components/, composables/useTimeline.ts, assets/css/main.css
server/api/           routes de l'API
server/lib/           db.ts (SQLite et schéma), store.ts (requêtes), feeds.ts (RSS, Atom, WordPress),
                      discovery.ts (détection de flux), timeline.ts (pagination et imports), guard.ts
shared/types.ts       types partagés entre le front et le serveur
scripts/feeds.ts      commande de gestion des médias
base/                 maquette d'origine
data/                 base SQLite (créée au lancement, ignorée par git)
```

## Vérifications

```bash
npx nuxi prepare
npx vue-tsc --noEmit -p .nuxt/tsconfig.app.json
npx vue-tsc --noEmit -p .nuxt/tsconfig.server.json
```
