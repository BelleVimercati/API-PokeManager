# 🚀 Guia de Instalação

Esta página não é só uma lista de comandos. A ideia é entender **o que cada comando faz**, para que, quando algo quebrar, eu saiba em qual etapa olhar.

Existem dois jeitos de rodar o projeto:

| Jeito | Quando usar |
|---|---|
| **Docker Compose** | Quero tudo funcionando rápido, sem instalar PostgreSQL na máquina |
| **Local (Node + Postgres)** | Estou desenvolvendo e quero hot-reload, debugger, logs do Prisma |

---

## 1. Pré-requisitos

- **Node.js**: o `Dockerfile` usa `node:26-alpine`. O ideal é usar a mesma versão localmente para que "funciona na minha máquina" signifique "funciona no container". O README cita v20+ como mínimo, mas o que foi testado de fato é a 26.
- **npm** (já vem com o Node).
- **Docker Desktop**, se for usar o Compose.
- **PostgreSQL**, só para rodar local sem Docker. Também dá para subir só o banco pelo Compose (veja a seção 4).

---

## 2. Variáveis de ambiente (`.env`)

```bash
cp .env.example .env
```

O `.env` guarda configurações que **mudam de um ambiente para outro** (minha máquina, o container, um servidor). Elas ficam fora do código por dois motivos:

1. **Segurança:** senhas não vão para o Git. O `.env` está no `.gitignore`; só o `.env.example` (sem segredos reais) é versionado.
2. **Flexibilidade:** o mesmo código roda em qualquer lugar mudando só a configuração.

O `import 'dotenv/config'` na primeira linha do [server.ts](../src/main/server.ts) lê o `.env` e coloca cada variável em `process.env`.

| Variável | Para que serve |
|---|---|
| `PORT` | Porta HTTP da API (padrão `3333`) |
| `NODE_ENV` | `development` liga os logs de query do Prisma (veja [client.ts](../src/infrastructure/database/prisma/client.ts)) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Credenciais com que o container do Postgres é criado |
| `POSTGRES_PORT` | Porta do Postgres exposta na minha máquina |
| `DATABASE_URL` | String de conexão que o **Prisma** usa quando rodo **fora** do Docker |
| `PGADMIN_EMAIL` / `PGADMIN_PASSWORD` / `PGADMIN_PORT` | Login e porta do pgAdmin (interface web do banco) |
| `USE_EXTERNAL_API` | `false` troca a PokéAPI real por um mock em memória (sem internet) |

> ⚠️ **Variável de ambiente é sempre string.** Em [makePokeApiGateway.factory.ts](../src/main/factories/makePokeApiGateway.factory.ts) a comparação é `=== 'false'` (texto), não `=== false` (booleano). `USE_EXTERNAL_API=False` ou `=0` **não** ativam o mock.

### A pegadinha do `DATABASE_URL`: `localhost` vs `postgres`

- **Fora do Docker**, a API roda na minha máquina e o banco está em `localhost:5432`, então o `.env` usa `@localhost:5432`.
- **Dentro do Docker**, cada serviço é um container separado. Para o container da API, `localhost` é *ele mesmo*, não o banco! Os containers se enxergam pelo **nome do serviço** na rede do Compose. Por isso o `docker-compose.yml` sobrescreve a URL com `@postgres:5432`.

Foi por isso que o `.env.example` ganhou o comentário "Usada pelo Prisma ao rodar fora do Docker".

---

## 3. Rodando com Docker Compose

```bash
docker-compose up --build
```

### O que acontece por baixo

O [docker-compose.yml](../docker-compose.yml) define **3 serviços**:

| Serviço | Imagem | Porta | Função |
|---|---|---|---|
| `api` | construída pelo `Dockerfile` | 3333 | A nossa API |
| `postgres` | `postgres:16-alpine` | 5432 | O banco |
| `pgadmin` | `dpage/pgadmin4` | 8080 | Interface web para inspecionar o banco |

Conceitos que aparecem ali:

- **`depends_on` com `condition: service_healthy`**: a API só sobe quando o Postgres está *pronto para aceitar conexões*, não apenas "iniciado". Quem decide isso é o **healthcheck**, que roda `pg_isready` a cada 5s. Sem ele, a API poderia tentar rodar as migrations antes de o banco aceitar conexões e falhar.
- **`volumes`** (`postgres_data`): os dados do banco ficam num volume, fora do container. Posso destruir e recriar o container sem perder os treinadores cadastrados. `docker-compose down -v` apaga os volumes também, ou seja, zera o banco.
- **`networks`** (`manager_network`): rede privada em que os containers se encontram pelo nome do serviço.
- **`command`** da API: `npx prisma migrate deploy && node dist/src/main/server.js`. Primeiro atualiza a estrutura do banco e só depois sobe o servidor. O `&&` garante que, se a migration falhar, a API não sobe com um banco desatualizado.

### O Dockerfile em dois estágios (*multi-stage build*)

```
Estágio 1 (builder): instala TUDO (inclusive devDependencies), gera o Prisma Client e compila o TS
Estágio 2 (runner):  instala só dependencies de produção e copia apenas o dist/ compilado
```

**Por quê?** A imagem final não precisa do TypeScript, do ESLint, do Vitest nem do código `.ts`. Ela fica menor, sobe mais rápido e tem menos coisa que pode ter vulnerabilidade.

Detalhes que aprendi apanhando (estão comentados no [Dockerfile](../Dockerfile)):

- `COPY package*.json` **antes** de `COPY . .`: o Docker faz cache por camada. Se só o código mudou, o `npm ci` (que é lento) não roda de novo.
- `apk add openssl`: o engine do Prisma precisa do OpenSSL, e a imagem Alpine não traz.
- `DATABASE_URL` provisória no `prisma generate`: o `prisma.config.ts` exige a variável, mas o `generate` não conecta no banco.
- Copiar o `*.node` à mão: o `tsc` compila o client gerado, mas não copia o binário do engine.
- O pacote `prisma` (CLI) está em `dependencies`, e não em `devDependencies`, porque o `migrate deploy` roda **no container de produção**.

### Serviços disponíveis

| O quê | Onde |
|---|---|
| API | http://localhost:3333/api/v1 |
| Swagger (docs interativas) | http://localhost:3333/api/docs |
| pgAdmin | http://localhost:8080 (`admin@manager.com` / `adminpassword`) |
| psql pelo terminal | `docker exec -it manager_postgres psql -U manager -d manager_db` |

---

## 4. Rodando localmente

```bash
npm install                  # 1. dependências
cp .env.example .env         # 2. configuração
npx prisma migrate deploy    # 3. cria as tabelas
npx prisma generate          # 4. gera o client tipado
npm run dev                  # 5. sobe com hot-reload
```

> 💡 Dá para usar o Docker só para o banco: `docker-compose up postgres`. A API roda local e o banco no container, acessível por `localhost:5432`.

O que cada passo faz:

1. **`npm install`**: lê o `package.json` e baixa as dependências para `node_modules/`.
2. **`cp .env.example .env`**: veja a seção 2.
3. **`npx prisma migrate deploy`**: aplica no banco as migrations da pasta `prisma/migrations` que ainda não rodaram. O Prisma registra quais já rodaram na tabela `_prisma_migrations`. Mais em [Histórico das Migrations](Historico-das-Migrations.md).
4. **`npx prisma generate`**: lê o `schema.prisma` e **gera código TypeScript** em `generated/prisma/`. É esse código que dá autocomplete em `prisma.trainer.findMany(...)`. **Toda vez que o schema mudar, preciso rodar de novo.**
5. **`npm run dev`**: roda `tsx watch src/main/server.ts`. O `tsx` executa TypeScript direto, sem compilar para JS antes, e o `watch` reinicia o servidor a cada arquivo salvo.

### `migrate deploy` vs `migrate dev`

| Comando | Quando | O que faz |
|---|---|---|
| `prisma migrate dev` | Desenvolvendo, depois de **mudar o schema** | Compara schema × banco, **cria** uma migration nova e aplica |
| `prisma migrate deploy` | Primeira instalação, Docker, produção | Só **aplica** as migrations que já existem. Nunca cria |

Regra prática: se eu **alterei o `schema.prisma`**, uso `migrate dev --name descricao_da_mudanca`. Se só baixei o projeto, uso `migrate deploy`.

---

## 5. Scripts do `package.json`

| Script | O que faz |
|---|---|
| `npm run dev` | Servidor com hot-reload (`tsx watch`) |
| `npm run build` | `tsc` compila → `tsc-alias` reescreve os imports `@domain/...` → copia o `openapi.json` para `dist/` |
| `npm start` | Roda o JS compilado (`dist/src/main/server.js`) |
| `npm run lint` | ESLint em `src` e `tests` |
| `npm run typecheck` | Checa os tipos de `src` **e** `tests`, sem gerar arquivos |
| `npm test` | Roda os testes unitários uma vez (Vitest) |
| `npm run test:watch` | Testes em modo watch |
| `npm run test:coverage` | Testes + relatório de cobertura em `coverage/index.html` |

Por que o `build` tem três etapas está explicado em [Padrões de Código](Padroes-de-Codigo.md#aliases-de-import-domain).

---

## 6. Conferindo se funcionou

```bash
# A Pokédex responde?
curl "http://localhost:3333/api/v1/pokedex/search?name=pikachu"

# Consigo criar um treinador?
curl -X POST http://localhost:3333/api/v1/trainers \
  -H "Content-Type: application/json" \
  -d '{ "name": "Ash Ketchum", "email": "ash@pokemon.com" }'
```

Se algo der errado, a próxima parada é [Problemas Comuns](Problemas-Comuns.md).

---

## 🧠 Perguntas para me testar

<details>
<summary>Por que dentro do Docker o DATABASE_URL usa <code>postgres</code> e fora usa <code>localhost</code>?</summary>

Cada container tem o próprio `localhost`. Dentro da rede do Compose, os containers se encontram pelo nome do serviço; o serviço do banco se chama `postgres`.
</details>

<details>
<summary>Qual a diferença entre <code>prisma generate</code> e <code>prisma migrate</code>?</summary>

O `migrate` mexe no **banco** (cria e altera tabelas). O `generate` mexe no **código** (gera o client TypeScript a partir do schema). São independentes: posso ter o banco certo e o client desatualizado, ou o contrário.
</details>

<details>
<summary>Para que serve o healthcheck do Postgres no Compose?</summary>

Para o `depends_on` esperar o banco estar **pronto para conexões**, e não só iniciado. Sem isso, o `migrate deploy` da API poderia rodar antes de o banco aceitar conexões e falhar.
</details>

<details>
<summary>Por que o Dockerfile tem dois estágios?</summary>

O primeiro precisa de ferramentas de build (TypeScript, devDependencies). O segundo só precisa rodar o JS. Separar deixa a imagem final menor e mais segura.
</details>
