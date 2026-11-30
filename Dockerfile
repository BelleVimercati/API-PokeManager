# ==========================================
# Base: o que os três estágios têm em comum
# ==========================================
FROM node:26-alpine AS base

WORKDIR /usr/src/app

# O engine do Prisma depende do OpenSSL, que não vem na imagem Alpine
RUN apk upgrade --no-cache && apk add --no-cache openssl

# Só os manifestos: o cache do "npm ci" sobrevive a mudanças no código
COPY package*.json .npmrc ./

# ==========================================
# Estágio 1: Build (Compilação do TypeScript)
# ==========================================
FROM base AS builder

RUN npm ci

COPY . .

# Gera o Prisma Client antes de compilar. O prisma.config.ts exige DATABASE_URL,
# mas o generate não conecta no banco, então um valor provisório é suficiente.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npx prisma generate
RUN npm run build

# ==========================================
# Estágio 2: Dependências de produção
# ==========================================
FROM base AS dependencies

RUN npm ci --omit=dev && npm cache clean --force

# ==========================================
# Estágio 3: Runner (Ambiente de Execução)
# ==========================================
FROM base AS runner

ENV NODE_ENV=production
ENV PORT=3333

# O Prisma pode precisar escrever na própria pasta, por isso o --chown
COPY --from=dependencies --chown=node:node /usr/src/app/node_modules ./node_modules
COPY --from=builder /usr/src/app/dist ./dist

# O tsc compila o client gerado, mas não copia o binário do engine
COPY --from=builder /usr/src/app/generated/prisma/*.node ./dist/generated/prisma/

# Schema, migrations e config usados pelo "prisma migrate deploy"
COPY prisma ./prisma
COPY prisma.config.ts ./

# Não roda como root
USER node

EXPOSE 3333

HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/health" || exit 1

# Aplica as migrations pendentes e troca o shell pelo Node (exec), para o
# processo receber o SIGTERM
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/src/main/server.js"]
