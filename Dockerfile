# Production image for the Hetzner server (see deploy/README.md).
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
# Builds on a 1 GB server (with swap): keep Node's heap in check.
ENV NODE_OPTIONS=--max-old-space-size=1536
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
# The stores are in Uzbekistan: "today", work hours and months follow Tashkent time, not the server's UTC.
ENV NODE_ENV=production PORT=3000 TZ=Asia/Tashkent
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.ts ./next.config.ts
EXPOSE 3000
# Applies pending migrations, then serves the app.
CMD ["npm", "start"]
