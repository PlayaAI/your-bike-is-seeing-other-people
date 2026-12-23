FROM node:22-alpine AS build
WORKDIR /src
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
COPY --from=build /src/package.json ./
COPY --from=build /src/node_modules/ws ./node_modules/ws
COPY --from=build /src/dist ./dist
COPY --from=build /src/dist-server ./dist-server
RUN mkdir /data && chown node:node /data
ARG COMMIT=dev
ENV NODE_ENV=production PORT=4517 YBISOP_SAVES=/data TRUST_PROXY=1 COMMIT=$COMMIT
USER node
VOLUME /data
EXPOSE 4517
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:4517/health || exit 1
CMD ["node", "dist-server/main.js"]
