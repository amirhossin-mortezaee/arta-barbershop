# ---------- Build stage ----------
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Public origin used for canonical / Open Graph URLs. Override at build time:
#   docker build --build-arg SITE_URL=https://your-domain.com -t arta-barbershop .
ARG SITE_URL=http://localhost:8787
ENV SITE_URL=$SITE_URL
RUN npm run build

# ---------- Runtime stage ----------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/shared ./shared
COPY .env.example ./.env.example
# Persist bookings by mounting a volume at /app/server/data
VOLUME ["/app/server/data"]
EXPOSE 8787
CMD ["node", "server/index.mjs"]
