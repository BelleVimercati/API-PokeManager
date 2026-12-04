# 📅 Changelog

A evolução do projeto, aula por aula, reconstruída a partir do histórico do Git (`git log`). Para cada fase: **o que entrou** e **o que eu aprendi**.

> O changelog conta a **história**. Para o estado **atual**, vale o resto da wiki.

---

## 🔑 Entrega 3: autenticação e segurança

- Cadastro e login com argon2id, JWT e refresh token rotativo.
- RBAC (`TRAINER`, `GYM_LEADER`, `ADMIN`), rotas `/me/team`, Helmet, CORS e rate limit.
- Validação do `.env` com Zod. Veja [Autenticação e Segurança](Autenticacao-e-Seguranca.md).

---

## 🧱 Entrega 1: fundação

### Estrutura inicial
`6252520 feat: setup initial clean architecture structure` · `493a83e feat: create Use cases`

- Pastas `domain`, `application`, `infrastructure`, `main`.
- Entidade `Pokemon` e um CRUD de Pokémons com use cases (`Create`, `List`, `GetById`, `Update`, `Delete`).
- Repositório **em memória** (`InMemoryPokemonRepository`).
- Factories na camada `main`.

**Aprendi:** a [Regra de Dependência](Clean-Architecture.md) e por que [factories](Injecao-de-Dependencias-e-Factories.md) centralizam a montagem. O repositório em memória precisava ser criado no nível do módulo, senão cada requisição via uma lista vazia.

### Finalização da Entrega 1
`98f782b feat: adicionando os arquivos para finalização do projeto`

- `InMemoryPokemonRepository` organizado na pasta `database/in-memory/`.
- Swagger/OpenAPI (`openapi.json`) em `/api/docs`.

### Docker e PostgreSQL
`c6c19e8 feat: adicionando aplicação ao docker`

- `Dockerfile` e `docker-compose.yml` (API + Postgres + pgAdmin).
- Primeira persistência real com **`pg`** (SQL puro): `connection.ts` (pool) e `PgPokemonRepository`, com as tabelas criadas por um `init.sql`.

**Aprendi:** pool de conexões, consultas parametrizadas (`$1`, `$2`) contra SQL injection, e que o `init.sql` só roda na primeira vez que o volume é criado.

---

## 🗄️ Aula 8: tabelas e filtros (PR #1)
`0cef756 feat: adicionando level e endpoint com filtro` · `b41a1d4 feat: adicionando treinadores` · `a586a02 feat: adicionando filtros`

- Campo `level` no Pokémon e use case de atualização de nível (`UpdatePokemonLevelUseCase`).
- Filtro na listagem de Pokémons, busca por nome (`SearchPokemonByNameUseCase`) e contagem (`CountPokemonUseCase`).
- **Treinadores** entram no sistema: entidade `Trainer`, use cases, rotas e `PgTrainerRepository`.
- Colunas em português (`nome`, `especialidade`), herdadas até hoje via `@map`.

**Aprendi:** filtros com `ILIKE`; código `23505` do Postgres para violação de `UNIQUE` (e-mail duplicado).

---

## 🔺 Aula 9: Prisma (PR #2)
`726f8c1 feat: adicionando prisma ao projeto e criando as migrations`

- `schema.prisma` e a primeira migration (`create_users_table`).
- `PrismaPokemonRepository` e `PrismaTrainerRepository` implementando **as mesmas interfaces**. Os use cases não mudaram.
- Dockerfile adaptado: `prisma generate` no build, OpenSSL, engine binário, `migrate deploy` na subida.

**Aprendi:** `migrate dev` vs `deploy`; client gerado; não misturar `init.sql` com migrations; `P2002`/`P2025`. Veja [Migrations](Historico-das-Migrations.md).

---

## ✅ Aula 10: validação (PR #3)
`d532117 feat: adicionando zod e validações da camada http`

- **Zod 4** e o middleware `validateRequest({ body, params, query })`.
- Schemas por rota com `.partial()`, `.pick()`, `.refine()`, `z.coerce`.

**Aprendi:** validação de formato vs de negócio; `req.query` somente leitura no Express 5; mudanças de API do Zod 3 → 4. Veja [Validação com Zod](Validacao-com-Zod.md).

---

## ⚠️ Aula 11: tratamento de erros (PR #4)
`917b757 feat: separando dominio e criando novos erros` · `d394040 feat: adicionando erros no use-case` · `576457e feat adicionado middleware`

- Hierarquia `AppError` → `NotFoundError`, `ConflictError`, `ServiceUnavailableError`, `UnauthorizedError`.
- `errorHandler` global, `PrismaErrorMapper`, 404 para rotas inexistentes, tratamento de JSON malformado.
- Use cases passam a **lançar** erros tipados; controllers ficam sem `try/catch`.

**Aprendi:** middleware de erro com 4 parâmetros; Express 5 encaminhando Promises rejeitadas; 400 vs 409 vs 503. Veja [Tratamento de Erros](Tratamento-de-Erros.md).

---

## 🔗 Aula 12: integração com a PokéAPI (PR #5)
`8535ed7 feat: adicionando arquivos de validação de treinadores` · `2ee8ed7 feat: integração` · `53f191f fix: corrigindo os erros e gateways`

- Contrato do gateway no domínio (na época, `pokemon-external-gateway.ts`) + `PokeApiAxiosGateway` em `infrastructure/gateways/` (timeout de 3s, camada anti-corrupção) + `ServiceUnavailableError`.
- O `CreatePokemonUseCase` passa a buscar os dados na PokéAPI para **enriquecer o catálogo local** (migration `add_pokeapi_fields_to_pokemons`).
- `InMemoryPokemonGateway` e a flag `USE_EXTERNAL_API` (no commit de correção).
- Schemas Zod de treinadores.

**Aprendi:** repositório vs gateway; timeout e falha em cascata; 404 externo como `null`. Veja [Integração com a PokéAPI](Integracao-com-a-PokeAPI.md).

---

## 🎒 V2: captura e reestruturação (branch atual)

### Captura
`58a16c7 feat: adicionando funcionalidade de captura`

- `CapturePokemonUseCase`, `GetTrainerTeamUseCase`, `ReleasePokemonUseCase`.
- Rotas `/trainers/:id/captures`, `/team`, `/team/:pokemonId`.
- Migration `add_trainer_to_pokemons` (FK + índice).
- Limite de 6 por time.
- O contrato do gateway é renomeado para `IPokeApiGateway`; as implementações vão para `infrastructure/providers/`, e a escolha mock/real ganha a própria factory (`makePokeApiGateway`).

### Correções em relação ao enunciado
`11dc39b feat: corrigindo discrepancias em relação ao enunciado` · `2940c5b enviando arquivos que ficaram pra trás`

- **Virada de modelo:** o catálogo local é removido; a PokéAPI vira a fonte dos dados e `pokemons` passa a guardar **só capturas** (migration `pokemons_as_captures`).
- Os use cases antigos de CRUD de Pokémon e o repositório `pg` saem; entram `SearchPokedexUseCase` e `GET /pokedex/search`.
- **Correção da race condition** com `createIfTeamHasRoom` (transação + `SELECT ... FOR UPDATE`).
- **Testes unitários** com Vitest (captura, time, soltar, Pokédex), incluindo o de 10 capturas simultâneas.
- Scripts `typecheck`, `test`, `test:coverage`.

**Aprendi:** race condition e locks ([Concorrência](Concorrencia-na-Captura.md)); migration destrutiva e *expand and contract* ([Migrations](Historico-das-Migrations.md)); fakes vs spies vs stubs ([Testes](Testes.md)). E que **reler o enunciado antes de começar** economiza uma migration destrutiva. 😅

### Documentação
- Wiki do projeto (esta pasta).

---

## Como manter este changelog

A cada PR ou entrega:
1. Uma seção com o nome da aula ou funcionalidade.
2. Os commits principais (hash curto + mensagem).
3. **O que entrou** (curto) e **o que aprendi** (com link para a página da wiki).
