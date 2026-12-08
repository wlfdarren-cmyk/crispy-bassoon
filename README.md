# Crispy Bassoon 💬 🎥 🔴

Application web de discussion en temps réel avec **partage de vidéos**, **directs (lives)** en WebRTC **et streaming musical**.

> Module streaming musical : PWA dédiée sur `/music/`, catalogue par artiste, HLS adaptatif, abonnement premium Mobile Money (FedaPay), sans publicité.

## Fonctionnalités

- **Chat temps réel** : salons publics, messages instantanés via Socket.IO
- **Partage de vidéos** : envoi de fichiers vidéo dans le chat, lecture intégrée avec streaming (support des plages `Range`)
- **Lives** : diffusez votre webcam en direct, les autres utilisateurs vous regardent via WebRTC (pair-à-pair), avec compteur de spectateurs
- **Comptes utilisateurs** : inscription / connexion, mots de passe hachés (bcrypt), sessions JWT
- **Streaming musical** (`/music/`) : espace artiste avec téléversement par lot, catalogue complet, lecteur HLS adaptatif 64k/192k (repli progressif Range), abonnement premium FedaPay (MTN MoMo, Moov Money) avec webhook signé

## Stack

- **Backend** : Node.js, Express, Socket.IO, SQLite (`node:sqlite`), Multer, JWT, FFmpeg (HLS), pg optionnel (PostgreSQL), stockage S3/R2 présigné SigV4
- **Frontend** : React 18 + Vite, Socket.IO client, WebRTC

## Démarrage

Prérequis : Node.js ≥ 22.13 (pour `node:sqlite`).

```bash
npm install

# Développement (serveur sur :3000, client Vite sur :5173)
npm run dev

# Production
npm run build
npm start          # sert l'interface buildée sur :3000
```

Ouvrez http://localhost:5173 en développement (ou http://localhost:3000 en production), créez un compte dans deux onglets/navigateurs pour discuter, échanger des vidéos et tester les lives entre eux.

## Configuration

| Variable          | Défaut          | Description                                   |
| ----------------- | --------------- | --------------------------------------------- |
| `PORT`            | `3000`          | Port du serveur                               |
| `JWT_SECRET`      | généré/stocké   | Secret de signature des tokens JWT            |
| `DATA_DIR`        | `./data`        | Dossier de données (SQLite + uploads)         |
| `MAX_UPLOAD`      | `209715200`     | Taille max d'une vidéo (200 Mo)               |
| `TURN_URLS`       | —               | Serveurs TURN séparés par des virgules (lives) |
| `TURN_USERNAME`   | —               | Identifiant TURN                              |
| `TURN_CREDENTIAL` | —               | Mot de passe TURN                             |

## Déploiement

### Docker

```bash
docker build -t crispy-bassoon .
docker run -p 3000:3000 -v crispy-data:/app/data crispy-bassoon
```

L'image est basée sur Debian slim (glibc) : le transcodage HLS via `ffmpeg-static` fonctionne en production.

### Render

`render.yaml` est prêt pour un déploiement Blueprint : disque persistant `/app/data` (base SQLite, audio, HLS), secrets `JWT_SECRET` et `MUSIC_AUTH_SECRET` générés automatiquement. Variables à renseigner dans le dashboard : `FEDAPAY_SECRET_KEY`, `FEDAPAY_WEBHOOK_SECRET`, `FEDAPAY_CALLBACK_URL` (paiements) et les variables `S3_*` + `STORAGE_DRIVER=s3` si vous utilisez Cloudflare R2 (sinon le disque persistant est utilisé).

### Render

Un blueprint [`render.yaml`](render.yaml) est fourni : « New + » → « Blueprint » sur le dépôt,
ou déploiement Docker sur n'importe quelle plateforme (Railway, Fly.io, VPS…).

Le disque monté sur `/app/data` conserve la base SQLite et les vidéos uploadées.

### WebRTC derrière Internet

En production, si deux participants sont sur des réseaux différents, un serveur TURN
est souvent nécessaire (NAT strict). Définissez `TURN_URLS`, `TURN_USERNAME` et
`TURN_CREDENTIAL` (par exemple avec [coturn](https://github.com/coturn/coturn) ou un
service comme Cloudflare Calls / Xirsys) ; la configuration est servie aux clients
via `/api/rtc`.

## Structure

```
server/          API Express + Socket.IO (auth, vidéos, signaling WebRTC)
server/music/   Module streaming musical (catalogue, HLS, paiements)
public/music/   PWA musique servie sur /music/
client/          Application React (Vite)
data/            Base SQLite et vidéos uploadées (non versionné)
```
