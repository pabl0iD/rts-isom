# Korona: serwer gry (mecze przez sieć i trwały świat). Budowany ze źródeł w repozytorium.
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY --from=build --chown=node:node /src/dist/ ./
# bez roota (świat Korony trzyma się w bazie, w kontenerze nic nie zapisujemy)
USER node
ENV PORT=8080 NODE_ENV=production
EXPOSE 8080
# zatrzymanie kontenera: serwer zapisuje świat Korony przed wyjściem
STOPSIGNAL SIGTERM
CMD ["node", "server.cjs"]
