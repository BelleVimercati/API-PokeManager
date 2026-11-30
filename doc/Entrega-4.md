# 🚀 Entrega 4: Docker, Testes, CI/CD e Cloud Deploy

**Projeto:** PokéManager API
**Autora:** Isabelle Vimercati · UFF / ICT · Departamento de Ciência da Computação (RCM)

## 🌍 Produção

| Item | Endereço |
|---|---|
| API | _preencher após o deploy_ |
| Swagger | _preencher após o deploy_ (`/api/docs`) |
| Pipeline | https://github.com/BelleVimercati/API-PokeManager/actions |

---

## ✅ Checklist do enunciado

| Entregável | Como foi atendido | Onde está |
|---|---|---|
| Dockerfile multi-stage | Estágios de build, dependências de produção e execução; usuário sem root e healthcheck | [Dockerfile](../Dockerfile) |
| `docker compose up` com API + PostgreSQL | Sobe direto do clone, aplica as migrations e espera o banco ficar saudável | [docker-compose.yml](../docker-compose.yml) |
| Testes unitários com repositórios em memória | Casos de uso, incluindo o limite de 6 e as capturas simultâneas | [tests/unit/](../tests/unit/) |
| Testes de integração/E2E com Supertest | Register, Login, Catch e List, em memória e contra PostgreSQL | [tests/integration/](../tests/integration/), [tests/e2e/](../tests/e2e/) |
| CI a cada push e PR | Lint, typecheck, testes, E2E, build e subida do Compose | [ci.yml](../.github/workflows/ci.yml) |
| API em cloud | Render (Docker), publicado só com o CI verde | [render.yaml](../render.yaml) |
| Banco em nuvem | Neon (PostgreSQL) | variável `DATABASE_URL` no Render |
| Swagger em produção | Servido pela própria API; a raiz `/` redireciona para ele | `/api/docs` |

---

## 🐳 Rodar com Docker

```bash
docker compose up --build
```

- API: http://localhost:3333/api/v1
- Swagger: http://localhost:3333/api/docs
- Saúde: http://localhost:3333/health

Sem `.env`, o Compose usa valores de desenvolvimento. Para criar o primeiro administrador, defina `ADMIN_EMAIL` e `ADMIN_PASSWORD` no `.env` e rode `docker compose exec api npm run seed:admin:prod`.

---

## 🧪 Testes

```bash
npm test                # unitários e de integração, sem banco e sem internet
npm run test:coverage   # com relatório de cobertura

# E2E: precisa de um PostgreSQL de teste (nunca o de produção)
export E2E_DATABASE_URL="postgresql://manager:password@localhost:5432/manager_db?schema=public"
DATABASE_URL="$E2E_DATABASE_URL" npx prisma migrate deploy
npm run test:e2e
```

---

## ☁️ Passo a passo do deploy

### 1. Banco no Neon
1. Crie um projeto em https://neon.tech, na região US East.
2. Copie a connection string **direta** (sem `-pooler` no endereço), com `sslmode=require`.

### 2. Código no GitHub
O Render publica a branch `main`. Envie a branch, abra o pull request, confira o CI verde e faça o merge.

### 3. API no Render
1. Em https://render.com, escolha **New → Blueprint** e selecione o repositório.
2. Informe a connection string do Neon em `DATABASE_URL`.
3. Aguarde o deploy: as migrations são aplicadas na inicialização.

### 4. Administrador em produção
Rode no seu computador, apontando para o Neon (as variáveis do terminal têm prioridade sobre o `.env`):

```bash
DATABASE_URL="<string do Neon>" ADMIN_EMAIL="<e-mail>" ADMIN_PASSWORD="<senha forte>" npm run seed:admin
```

### 5. Conferir
- `/health` responde `{"status":"ok"}`.
- `/api/docs` abre; cadastro, login e captura funcionam pelo botão **Try it out**.
- **Rate limit:** acesse a API de duas redes diferentes (Wi-Fi e celular) e compare o cabeçalho `RateLimit`. Cada rede deve ter o próprio contador. Se o contador for compartilhado, aumente `TRUST_PROXY_HOPS` no Render, um de cada vez.

---

## ⚠️ Limitações do plano gratuito

- O Render suspende o serviço após um período sem acessos; a primeira requisição seguinte pode levar cerca de um minuto.
- O contador do rate limit fica em memória e zera a cada reinício.
