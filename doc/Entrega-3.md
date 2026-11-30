# 🔑 Entrega 3: Autenticação JWT, Autorização RBAC e Hardening OWASP

**Projeto:** PokéManager API
**Autora:** Isabelle Vimercati · UFF / ICT · Departamento de Ciência da Computação (RCM)
**Stack adicionada:** argon2 · jsonwebtoken · Helmet · cors · express-rate-limit · Supertest

---

## ✅ Checklist do enunciado

### Endpoints mínimos (prefixo `/api/v1`)

| Requisito | Proteção | Onde está |
|---|---|---|
| `POST /auth/register`: cadastro com senha criptografada | Pública + rate limit | [RegisterTrainerUseCase](../src/application/use-cases/Auth/RegisterTrainerUseCase.ts) |
| `POST /auth/login`: access token (JWT) e refresh token | Pública + rate limit | [LoginUseCase](../src/application/use-cases/Auth/LoginUseCase.ts) |
| `POST /me/team/catch`: id do treinador vem do token | JWT | [me.routes.ts](../src/infrastructure/http/routes/me.routes.ts) |
| `DELETE /me/team/:captureId`: só o dono solta | JWT + dono | [ReleasePokemonUseCase](../src/application/use-cases/Capture/ReleasePokemonUseCase.ts) |
| `PATCH /trainers/:id/role`: alteração de papel | JWT + RBAC (`GYM_LEADER`, `ADMIN`) | [ChangeTrainerRoleUseCase](../src/application/use-cases/Trainer/ChangeTrainerRoleUseCase.ts) |

### Requisitos técnicos

| Requisito | Como foi atendido | Onde está |
|---|---|---|
| bcrypt ou argon2 | argon2id | [argon2-password-hasher.ts](../src/infrastructure/providers/argon2-password-hasher.ts) |
| Middleware JWT com `Authorization: Bearer <token>` | Valida formato, assinatura, algoritmo (HS256), emissor, audiência e validade | [authenticate.ts](../src/infrastructure/http/middlewares/authenticate.ts) |
| Helmet, CORS e Rate Limiter | Lista de origens no CORS; limite geral e limite mais rígido em `/auth` | [security.ts](../src/infrastructure/http/middlewares/security.ts) |
| DTOs e serialização | Entrada tipada com `z.infer`; saída por uma única função com lista explícita de campos | [trainer-response.dto.ts](../src/infrastructure/http/dtos/trainer-response.dto.ts) |
| Validação do `.env` com Zod no startup | O servidor não sobe se algo for inválido | [env-schema.ts](../src/main/config/env-schema.ts) |

---

## 🎬 Como usar

```bash
# 1. Configurar: gere um JWT_SECRET e preencha ADMIN_EMAIL e ADMIN_PASSWORD
cp .env.example .env

# 2. Subir API e banco (as migrations rodam sozinhas)
docker-compose up --build

# 3. Criar o primeiro ADMIN
docker-compose exec api npm run seed:admin:prod
```

Fora do Docker: `npx prisma migrate deploy && npx prisma generate`, depois `npm run seed:admin` e `npm run dev`.

```bash
# Cadastro
curl -X POST http://localhost:3333/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{ "name": "Ash Ketchum", "email": "ash@pokemon.com", "password": "pikachu123" }'

# Login: guarde o accessToken e o refreshToken
curl -X POST http://localhost:3333/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{ "email": "ash@pokemon.com", "password": "pikachu123" }'

# Capturar e ver o próprio time
curl -X POST http://localhost:3333/api/v1/me/team/catch \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{ "name": "pikachu" }'
curl http://localhost:3333/api/v1/me/team -H "Authorization: Bearer $TOKEN"

# Alterar papel (token de GYM_LEADER ou ADMIN)
curl -X PATCH http://localhost:3333/api/v1/trainers/2/role \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{ "role": "GYM_LEADER" }'
```

No Swagger (`/api/docs`), use o botão **Authorize** com o `accessToken`.

---

## 🛡️ Decisões de segurança

| Risco | Proteção |
|---|---|
| Descobrir quais e-mails têm conta pelo login | Mesma mensagem para e-mail e senha errados, com comparação de hash nos dois casos |
| Escolher o próprio papel no cadastro | O campo `role` do cliente é ignorado |
| Escalada de privilégio | `GYM_LEADER` não concede nem remove `ADMIN`; ninguém altera o próprio papel |
| Token antigo após rebaixamento | O papel é lido do banco a cada requisição |
| Vazamento do banco | Senhas em argon2id; refresh tokens guardados só como SHA-256 |
| Roubo de refresh token | Uso único; reuso encerra todas as sessões do treinador |
| Ver ou soltar Pokémon alheio | `404`, sem revelar que a captura existe |
| Força bruta | Rate limit por IP em `/auth` (`429`) |
| Corpo gigante | Limite de 10 kB (`413`) |
| Coleta de e-mails | E-mail visível só para o dono e a liderança |

**Limitações conhecidas:** o cadastro informa quando um e-mail já existe (`409`); o contador do rate limit fica em memória (zera ao reiniciar e não é compartilhado entre instâncias); o access token continua válido por até 15 minutos após o logout.

---

## ⚠️ Mudanças em relação à Entrega 2

| Antes | Agora |
|---|---|
| `POST /trainers` | `POST /auth/register` |
| `POST /trainers/:trainerId/captures` | `POST /me/team/catch` |
| `DELETE /trainers/:trainerId/team/:pokemonId` | `DELETE /me/team/:captureId` |
| `GET /trainers...` aberto | Exige token |
| `PUT /trainers/:id` aberto | Só o próprio treinador ou `ADMIN` |

Treinadores criados antes desta entrega continuam no banco, mas não têm senha e não conseguem fazer login.

Rotas extras: `POST /auth/refresh`, `POST /auth/logout` e `GET /me/team`.

---

## 🧪 Testes

```bash
npm test            # 61 testes, sem banco e sem internet
npm run typecheck
npm run lint
```

- [Auth.spec.ts](../tests/unit/Auth.spec.ts): hash, login, rotação, reuso, expiração e logout.
- [api.spec.ts](../tests/integration/api.spec.ts): 401, 403, 404, 413, 429, CORS, Helmet e ausência de hash nas respostas.
- [envSchema.spec.ts](../tests/unit/envSchema.spec.ts): configurações inválidas.

Os testes de rota usam repositórios em memória; eles não exercitam o PostgreSQL.
