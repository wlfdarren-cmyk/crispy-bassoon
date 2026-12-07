# Crispy Bassoon 🎵🇧🇯

Application web de streaming musical **sans publicité** dédiée aux artistes du Bénin. Les artistes téléversent leur catalogue complet ; les auditeurs écoutent gratuitement, sans interruption publicitaire.

> Branche historique chat/lives : voir [`vibe/chat-videos-lives-d79b97`](https://github.com/wlfdarren-cmyk/crispy-bassoon/tree/vibe/chat-videos-lives-d79b97).

## Fonctionnalités

- **Auditeurs** : catalogue public, écoute instantanée sans compte, lecteur avec file d'attente automatique, streaming par requêtes HTTP Range (avance/retour rapides, résistant aux connexions instables).
- **Artistes** : inscription/connexion, téléversement par lot (drag & drop de plusieurs fichiers), album/genre/année, statistiques d'écoute par morceau.
- **PWA installable** : manifest + service worker (cache du shell applicatif).
- **Zéro publicité, zéro tracker**.

## Stack

- Node.js ≥ 22.5 (API `node:sqlite` intégrée — aucune dépendance native)
- Express 5 + Multer (upload multipart)
- SQLite (WAL) — fichiers de base et audio hors dépôt
- Frontend : PWA vanilla HTML/CSS/JS

## Démarrage

```bash
npm install
npm start          # http://localhost:3000
```

Variables d'environnement (facultatives) :

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port d'écoute |
| `DB_PATH` | `./data.db` | Chemin de la base SQLite |
| `UPLOAD_DIR` | `./uploads` | Dossier des fichiers audio |
| `AUTH_SECRET` | aléatoire | Clé de signature des jetons (à définir en production) |

## API

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/api/artists/register` | Inscription artiste → jeton |
| `POST` | `/api/artists/login` | Connexion → jeton |
| `GET` | `/api/artists` | Liste des artistes |
| `GET` | `/api/artists/:id` | Artiste + catalogue complet |
| `GET` | `/api/tracks` | Tous les morceaux |
| `POST` | `/api/tracks` | Téléversement (auth, champ `files`, multiple) |
| `GET` | `/api/stream/:trackId` | Streaming audio avec support `Range` |

## Sécurité & limites du MVP

- Mots de passe hachés (scrypt + sel), jetons HMAC-SHA256 signés.
- Le MVP est mono-instance : pour la production, remplacer SQLite par PostgreSQL, stocker l'audio sur un stockage objet (ex. Cloudflare R2) derrière un CDN, ajouter la transcodification HLS (FFmpeg), la vérification des droits d'auteur (BUBEDRA) et les paiements mobiles (FedaPay/CinetPay : MTN MoMo, Moov Money).

## Licence

MIT
