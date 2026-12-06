# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY client ./client
COPY server ./server
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production
ENV DATA_DIR=/app/data
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY --from=build /app/client/dist ./client/dist
VOLUME /app/data
EXPOSE 3000
CMD ["node", "server/index.js"]
