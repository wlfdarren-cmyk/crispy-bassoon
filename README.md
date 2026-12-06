# Crispy Bassoon 💬 🎥 🔴

Application web de discussion en temps réel avec **partage de vidéos** et **directs (lives)** en WebRTC.

## Fonctionnalités

- **Chat temps réel** : salons publics, messages instantanés via Socket.IO
- **Partage de vidéos** : envoi de fichiers vidéo dans le chat, lecture intégrée avec streaming (support des plages `Range`)
- **Lives** : diffusez votre webcam en direct, les autres utilisateurs vous regardent via WebRTC (pair-à-pair), avec compteur de spectateurs
- **Comptes utilisateurs** : inscription / connexion, mots de passe hachés (bcrypt), sessions JWT

## Stack

- **Backend** : Node.js, Express, Socket.IO, SQLite (`node:sqlite`), Multer, JWT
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

| Variable      | Défaut          | Description                              |
| ------------- | --------------- | ---------------------------------------- |
| `PORT`        | `3000`          | Port du serveur                          |
| `JWT_SECRET`  | généré/stocké   | Secret de signature des tokens JWT       |
| `DATA_DIR`    | `./data`        | Dossier de données (SQLite + uploads)    |
| `MAX_UPLOAD`  | `209715200`     | Taille max d'une vidéo (200 Mo)          |

## Structure

```
server/          API Express + Socket.IO (auth, vidéos, signaling WebRTC)
client/          Application React (Vite)
data/            Base SQLite et vidéos uploadées (non versionné)
```
