# 🗺️ Roadmap

O que falta fazer, o que eu quero melhorar e como eu faria cada coisa. As ideias vêm de três fontes: o [TODO.todo](../TODO.todo) do projeto, os pontos de atenção levantados nas páginas desta wiki e coisas que aprendi que existem.

Legenda: 🎯 planejado (está no TODO) · 🔧 melhoria técnica · 💡 ideia

---

## 🎯 Planejado (Trabalho 2)

### ✅ Testes unitários
**Feito.** Use cases de captura, time, soltar e Pokédex. Veja [Testes](Testes.md).
Falta: os use cases de **Treinador**.

### 🎯 Troca de Pokémons entre treinadores

**Ideia:** o Ash dá um Pikachu para a Misty e recebe um Staryu.

**Como eu faria:**
- Rota: `POST /trades` com `{ fromTrainerId, fromPokemonId, toTrainerId, toPokemonId }`.
- Use case `TradePokemonUseCase`:
  1. os dois treinadores existem?
  2. cada Pokémon pertence a quem diz pertencer?
  3. troca o `trainerId` dos dois numa **transação**.
- **Atenção à concorrência** (aprendi com a [captura](Concorrencia-na-Captura.md)): travar **as duas** linhas de treinador com `FOR UPDATE`. Para evitar **deadlock** (A espera B e B espera A), travar sempre na mesma ordem, por exemplo o menor id primeiro.
- Uma troca 1 por 1 não altera o tamanho dos times, então não esbarra no limite de 6. Uma **doação** (1 por 0) esbarraria, e precisaria checar a vaga do destinatário.
- Opcional: um fluxo de "proposta" (`PENDING` → `ACCEPTED`/`REJECTED`), em que o outro treinador aceita. Isso exigiria uma tabela `trades`.

### 🎯 Nível do treinador e faixa de captura

**Ideia:** um treinador de nível baixo não consegue capturar Pokémons muito fortes.

**Como eu faria:**
- Migration: `ALTER TABLE trainers ADD COLUMN level INTEGER NOT NULL DEFAULT 1` (com `DEFAULT`, porque já existem treinadores).
- Definir o que é "Pokémon forte": soma dos stats base? `baseExperience`? Por exemplo, `baseExperience <= trainer.level * 50`.
- A regra entra no `CapturePokemonUseCase`, **depois** de buscar na PokéAPI (porque precisa dos dados) → `409` ou `422` com mensagem clara.
- Como o treinador sobe de nível? A cada N capturas? Um endpoint de batalha? Isso precisa ser decidido antes.
- Escrever os testes **antes** (TDD) seria um bom exercício aqui.

---

## 🔧 Melhorias técnicas

### Organização e nomes
- [ ] Renomear `IPgTrainerRepository` → `ITrainerRepository`. A interface do domínio não deve citar tecnologia.
- [ ] Padronizar nomes de arquivo (hoje há `PascalCase`, `camelCase.repository`, `kebab-case`).
- [ ] Padronizar o idioma das mensagens de sucesso (hoje em inglês) com as de erro (em português).
- [ ] Criar alias `@generated/*` para o client do Prisma.
- [ ] **Remover `dist/` do Git.** A pasta está versionada com arquivos **antigos** (`PokemonController`, `pgPokemon.repository`...) que não existem mais em `src/`. Build é artefato, não código-fonte: adicionar `dist/` ao `.gitignore` e `git rm -r --cached dist`.
- [ ] Atualizar o `SETUP.md` (a árvore de pastas cita `config/`, que não existe) e o `doc/Anotations.md` (exemplos da época do CRUD de Pokémons).

### Validação
- [ ] Mensagens em português no `trainerIdRouteParamsSchema` (hoje caem no padrão do Zod, em inglês).
- [ ] Normalizar e-mail com `.toLowerCase()` (hoje `Ash@x.com` ≠ `ash@x.com`).
- [ ] Permitir remover e-mail/especialidade no `PUT` (aceitar `null` explicitamente).

### Testes
- [ ] Testes dos use cases de Treinador.
- [ ] Testes dos schemas Zod.
- [ ] Testes de **integração** dos repositórios Prisma contra um Postgres real (Testcontainers ou um serviço no Compose). Principalmente para provar o `FOR UPDATE` com o banco de verdade, de forma automática.
- [ ] Testes do `PokeApiAxiosGateway` com rede simulada (`msw`/`nock`).
- [ ] Testes de rota com `supertest`. Para isso, separar o `app` (exportado) do `app.listen` no `server.ts`.
- [ ] **CI** com GitHub Actions: rodar `lint`, `typecheck` e `test` em todo PR.

### PokéAPI
- [ ] **Cache** das respostas (memória com TTL, ou Redis).
- [ ] **Retry** com backoff para falhas momentâneas.
- [ ] **Circuit breaker**.

### Operação
- [ ] Logger estruturado (`pino`) no lugar de `console.log`/`console.error`.
- [ ] Rota `GET /health` (checa API + banco) para o Docker e monitoramento.
- [ ] Validar as variáveis de ambiente na inicialização com Zod (falhar cedo se faltar `DATABASE_URL`).
- [ ] *Graceful shutdown*: fechar o Prisma ao receber `SIGTERM`.
- [ ] `.gitattributes` para resolver o CRLF/LF.

---

## 💡 Ideias de funcionalidades

| Ideia | Notas |
|---|---|
| **Autenticação** (JWT) | O `UnauthorizedError` (401) já existe esperando. Com login, o `trainerId` viria do token, não da URL, e a regra "só solta os próprios" vira segurança de verdade. |
| **Excluir treinador** | `DELETE /trainers/:id`. O `ON DELETE CASCADE` já apaga o time junto. |
| **Subir de nível** | `PATCH /trainers/:id/team/:pokemonId/level`. Stats poderiam crescer com o nível. |
| **Apelido** | Coluna `nickname` na captura: "Pikachu do Ash" → "Sparky". |
| **Paginação** | `GET /trainers?page=1&limit=20`, com `meta: { total, page }` no envelope. |
| **Filtros** | `GET /trainers/:id/team?type=fire`. O array `types` do Postgres suporta `has`. |
| **Ranking** | Treinadores com o time de maior soma de stats. As colunas separadas de stats ajudam aqui. |
| **Batalha** | Comparar stats de dois Pokémons e considerar vantagem de tipo. |
| **Rate limiting** | Limitar requisições por IP para proteger a API e a PokéAPI (`express-rate-limit`). |

---

## Como uso esta página

Quando terminar algo, marco `[x]` e registro no [Changelog](Changelog.md). Se a solução envolveu uma decisão difícil, crio um ADR em [Decisões Técnicas](Decisoes-Tecnicas.md).
