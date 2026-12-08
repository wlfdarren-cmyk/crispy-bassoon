# Crispy Bassoon 🎵🇧🇯

Application web de streaming musical **sans publicité** dédiée aux artistes du Bénin. Les artistes téléversent leur catalogue complet ; les auditeurs écoutent gratuitement, sans interruption publicitaire.

> Branche historique chat/lives : voir [`vibe/chat-videos-lives-d79b97`](https://github.com/wlfdarren-cmyk/crispy-bassoon/tree/vibe/chat-videos-lives-d79b97).

## Fonctionnalités

- **Auditeurs** : catalogue public, écoute instantanée sans compte, lecteur avec file d'attente automatique, streaming HLS adaptatif 64k/192k (repli automatique sur flux progressif HTTP Range), abonnement premium par Mobile Money.
- **Artistes** : inscription/connexion, téléversement par lot (drag & drop de plusieurs fichiers), album/genre/année, statistiques d'écoute par morceau.
- **Paiements** : FedaPay (MTN MoMo, Moov Money) avec webhook signé HMAC-SHA256.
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

Variables d'environnement :

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port d'écoute |
| `DB_DRIVER` | `sqlite` | `sqlite` ou `postgres` |
| `DB_PATH` | `./data.db` | Chemin de la base SQLite |
| `DATABASE_URL` | — | Connexion PostgreSQL (si `DB_DRIVER=postgres`) |
| `STORAGE_DRIVER` | `local` | `local` ou `s3` (compatible Cloudflare R2) |
| `UPLOAD_DIR` | `./uploads` | Dossier des fichiers audio (cache local en mode `s3`) |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` | — | Configuration S3/R2 |
| `HLS_DIR` | `./uploads/hls` | Cache des variantes HLS transcodées |
| `AUTH_SECRET` | aléatoire | Clé de signature des jetons (à définir en production) |
| `FEDAPAY_SECRET_KEY` | — | Clé API FedaPay (sandbox : `FEDAPAY_BASE_URL=https://sandbox-api.fedapay.com`) |
| `FEDAPAY_WEBHOOK_SECRET` | — | Secret de vérification du webhook FedaPay |
| `FEDAPAY_CALLBACK_URL` | — | URL de retour après paiement |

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

## Déploiement

```bash
docker compose up -d --build   # app + PostgreSQL 16
```

En mode `STORAGE_DRIVER=s3`, l'audio est répliqué vers un stockage objet S3-compatible (Cloudflare R2) et `/api/stream/:id` redirige (302) vers une URL présignée SigV4 — la bande passante du serveur n'est plus consommée par le streaming.

## Tests

```bash
npm test   # vecteurs SigV4 + 34 tests de bout en bout (auth, upload, HLS, paiements FedaPay simulés, PWA)
```

La CI exécute la suite sur SQLite **et** sur PostgreSQL 16 (service container).

## Sécurité & limites du MVP

- Mots de passe hachés (scrypt + sel), jetons HMAC-SHA256 signés, webhooks FedaPay vérifiés par signature.
- Avant une vraie mise en production : vérification des droits d'auteur (BUBEDRA), activation réelle du compte FedaPay (clés live), CDN devant le stockage objet, mode hors-ligne complet, et durcissement CORS/rate-limiting.

## Licence

MIT
