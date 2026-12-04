# 🧭 Decisões Técnicas (ADRs)

## O conceito

Um **ADR** (*Architecture Decision Record*) é um registro curto de **uma decisão técnica importante**: o contexto, o que foi decidido, as alternativas e as consequências.

**Por que registrar?** Daqui a seis meses eu vou olhar o código e pensar *"por que diabos eu fiz assim?"*. O código mostra **o quê**; o ADR guarda **o porquê**. Sem ele, ou eu desfaço uma boa decisão por não lembrar o motivo, ou fico com medo de mudar uma decisão ruim.

Formato usado aqui:
- **Contexto**: qual era o problema
- **Decisão**: o que escolhi
- **Alternativas**: o que mais considerei
- **Consequências**: o que ganhei e o que perdi

---

## ADR-001: Clean Architecture

**Contexto:** projeto da disciplina, que ia crescer aula a aula (memória → banco → validação → integração externa). Eu sabia que as tecnologias iam mudar no caminho.

**Decisão:** quatro camadas (`domain`, `application`, `infrastructure`, `main`) com a Regra de Dependência.

**Alternativas:**
- *MVC simples* (rotas → controllers que acessam o banco direto): menos arquivos, mas cada troca de tecnologia mexeria em tudo.
- *NestJS*: já traz uma arquitetura e DI prontas, mas esconde os conceitos que eu queria aprender.

**Consequências:**
- ✅ Troquei memória → `pg` → Prisma sem tocar nos use cases.
- ✅ Testes unitários sem banco nem rede.
- ❌ Mais arquivos e "cerimônia". Adicionar um campo mexe em 5 ou 6 lugares.

📄 [Clean Architecture](Clean-Architecture.md)

---

## ADR-002: Prisma no lugar de `pg` (SQL puro)

**Contexto:** a primeira versão com banco usou `pg` com SQL escrito à mão e um `init.sql`. A aula 9 introduziu ORMs.

**Decisão:** Prisma como ORM, com migrations como **única** fonte da estrutura do banco.

**Alternativas:**

| | `pg` | Prisma | TypeORM / Sequelize |
|---|---|---|---|
| Tipagem | Manual | **Gerada do schema** | Via decorators/classes |
| Migrations | Manual (`init.sql`) | **Geradas** | Geradas |
| Controle do SQL | Total | Menor (`$queryRaw` quando precisa) | Médio |

**Consequências:**
- ✅ Tipos automáticos: se renomeio uma coluna, o TS aponta todos os lugares afetados.
- ✅ Migrations versionadas e reproduzíveis.
- ❌ Passo extra (`prisma generate`) e complicações no Docker (engine binário, OpenSSL).
- ❌ O `FOR UPDATE` precisou de `$queryRaw`, porque o Prisma não tem API para locks.

📄 [Modelo de Dados](Modelo-de-Dados.md) · [Migrations](Historico-das-Migrations.md)

---

## ADR-003: A PokéAPI é a fonte dos dados; o banco guarda só capturas

**Contexto:** a primeira modelagem tinha uma tabela `pokemons` como **catálogo local**, com CRUD completo. Relendo o enunciado, ficou claro que os dados deveriam vir da PokéAPI.

**Decisão:** não manter catálogo. A tabela `pokemons` vira **capturas**, sempre com dono. A Pokédex consulta a PokéAPI ao vivo.

**Alternativas:**
- *Importar a PokéAPI inteira para o banco* (seed): consultas rápidas e offline, mas seriam milhares de registros para sincronizar.
- *Manter catálogo + capturas* (duas tabelas): duplicaria responsabilidade com a PokéAPI.

**Consequências:**
- ✅ Banco pequeno e com uma responsabilidade clara.
- ✅ Sempre os dados oficiais e atualizados na busca.
- ❌ A captura e a Pokédex dependem da PokéAPI estar no ar (mitigado com timeout, 503 e o mock).
- ❌ Migration destrutiva para mudar o modelo (aceitável em dev).

📄 [Modelo de Dados](Modelo-de-Dados.md) · [Histórico das Migrations](Historico-das-Migrations.md) (migration 4)

---

## ADR-004: Stats copiados no momento da captura (snapshot)

**Contexto:** ao capturar, os dados poderiam ser só referenciados (guardar o `pokedexId` e buscar o resto na PokéAPI ao listar o time) ou copiados.

**Decisão:** copiar tipos, stats e imagem para a linha da captura.

**Consequências:**
- ✅ `GET /team` não depende da PokéAPI: é rápido e funciona mesmo com ela fora.
- ✅ Abre caminho para stats **individuais** no futuro (cada Pokémon evoluir diferente ao subir de nível).
- ❌ Se a PokéAPI corrigir um stat, as capturas antigas mantêm o valor antigo (que, como registro histórico, é até o comportamento desejado).

---

## ADR-005: Garantir o limite de 6 com transação + `SELECT ... FOR UPDATE`

**Contexto:** a checagem "conta e depois insere" permite passar de 6 com capturas simultâneas (race condition).

**Decisão:** o repositório oferece `createIfTeamHasRoom`, que, numa transação, trava a linha do treinador, conta e insere. O use case mantém uma checagem rápida **antes** da PokéAPI só como otimização.

**Alternativas:** `SERIALIZABLE` + retry, coluna contadora com `CHECK`, `UNIQUE(trainer_id, slot)`, advisory lock, lock otimista, mutex em memória.

**Consequências:**
- ✅ Correto mesmo com várias instâncias da API.
- ✅ Treinadores diferentes não se bloqueiam.
- ❌ Uma regra "atômica" no contrato do repositório, que exige que cada implementação garanta a atomicidade do seu jeito.

📄 [Concorrência na Captura](Concorrencia-na-Captura.md) (com a tabela completa das alternativas)

---

## ADR-006: Validação na borda com Zod + middleware

**Contexto:** os controllers repassavam `req.body` sem checar nada; erros de formato viravam 500 no banco.

**Decisão:** schemas Zod por rota, aplicados por um middleware genérico `validateRequest({ body, params, query })`.

**Alternativas:**
- *Validação manual no controller*: repetitiva e inconsistente.
- *Joi / class-validator / express-validator*: funcionam, mas o Zod tem melhor integração com TypeScript (infere os tipos do schema) e transforma os dados.

**Consequências:**
- ✅ Erros 400 padronizados, com todos os problemas listados.
- ✅ Os dados chegam ao controller já limpos (trim, minúsculas, números).
- ❌ Pegadinhas do Express 5 (`req.query` somente leitura) e do Zod 4 (API diferente da maioria dos tutoriais).

📄 [Validação com Zod](Validacao-com-Zod.md)

---

## ADR-007: Erros tipados com status + handler global

**Contexto:** cada controller tratava erros do seu jeito, comparando mensagens.

**Decisão:** hierarquia `AppError` → `NotFoundError`/`ConflictError`/... com `statusCode`; um `errorHandler` global no fim da cadeia; controllers sem `try/catch` (aproveitando o Express 5).

**Alternativas:** erros de domínio **sem** status, mapeados para HTTP na camada de infraestrutura. É mais "puro", porém exige uma tabela de mapeamento a mais.

**Consequências:**
- ✅ Use cases e controllers limpos; formato de erro único.
- ✅ Erros inesperados nunca vazam detalhes.
- ❌ O domínio "sabe" de status HTTP (concessão consciente).

📄 [Tratamento de Erros](Tratamento-de-Erros.md)

---

## ADR-008: Pokémon de outro treinador responde 404, não 403

**Contexto:** no `DELETE /trainers/1/team/{id}`, o `id` pode existir mas ser de outro treinador.

**Decisão:** responder exatamente como se não existisse: `404 Pokémon não encontrado no time deste treinador`.

**Alternativa:** `403 Forbidden`, que é semanticamente "existe, mas você não pode".

**Consequências:**
- ✅ Não revela a existência de recursos alheios (evita **enumeração**).
- ✅ Do ponto de vista do treinador, "não está no meu time" é a verdade.
- ❌ Pode confundir na depuração ("mas esse id existe!"). A mensagem "no time deste treinador" ajuda.

---

## ADR-009: Axios com timeout de 3s e falhas → 503

**Contexto:** a PokéAPI é externa e pode cair ou ficar lenta.

**Decisão:** instância Axios com `timeout: 3000`; 404 → `null`; falhas de infraestrutura → `ServiceUnavailableError` (503); erros não-Axios sobem como 500.

**Alternativas:** `fetch` nativo do Node (sem dependência, mas timeout via `AbortController` e sem `isAxiosError`), retry automático, cache.

**Consequências:**
- ✅ Nenhuma requisição fica pendurada; o cliente sabe que deve tentar depois.
- ❌ Sem retry nem cache: uma oscilação de 1 segundo já vira 503.

📄 [Integração com a PokéAPI](Integracao-com-a-PokeAPI.md)

---

## ADR-010: Mock da PokéAPI ligado por variável de ambiente

**Decisão:** `USE_EXTERNAL_API=false` → `InMemoryPokemonGateway` (pikachu, charmander, bulbasaur). A escolha fica numa factory.

**Consequências:**
- ✅ Desenvolvimento e apresentações offline; mesmo gateway falso nos testes.
- ❌ Só 3 Pokémons: qualquer outro dá 404 no modo mock.

---

## ADR-011: DI manual com factories (sem container)

**Decisão:** funções `make*` na camada `main` dão `new` nas dependências.

**Alternativa:** `tsyringe`/`inversify` (decorators e container).

**Consequências:**
- ✅ Zero mágica: vejo exatamente o que é criado.
- ❌ Ficaria verboso com dezenas de controllers. Para 3, é perfeito.

📄 [Injeção de Dependências e Factories](Injecao-de-Dependencias-e-Factories.md)

---

## ADR-012: UUID gerado na aplicação para capturas; SERIAL para treinadores

**Decisão:** `randomUUID()` no use case para a captura; `autoincrement()` no banco para o treinador.

**Consequências:**
- ✅ A entidade `Pokemon` nasce completa, sem precisar do banco para ter id.
- ✅ Ids de captura não são adivinháveis.
- ✅ Ids de treinador são curtos e práticos nas URLs.
- ❌ Duas estratégias diferentes no mesmo projeto: é preciso saber o motivo de cada uma (e por isso este ADR existe).

📄 [Modelo de Dados](Modelo-de-Dados.md#chave-primária-serial-no-treinador-uuid-na-captura)

---

## ADR-013: Docker multi-stage + migrations na subida

**Decisão:** Dockerfile em dois estágios (build/runner); o `command` do Compose roda `prisma migrate deploy && node ...`; a API espera o healthcheck do Postgres.

**Consequências:**
- ✅ Imagem final enxuta; `docker-compose up` sobe tudo pronto, com o banco migrado.
- ❌ O `prisma` (CLI) precisa ficar em `dependencies` (vai para a imagem de produção).
- ❌ Com várias réplicas da API, todas tentariam migrar ao subir. O Prisma usa um lock para isso, mas em produção o comum é migrar num passo separado do deploy.

📄 [Guia de Instalação](Guia-de-Instalacao.md#3-rodando-com-docker-compose)

---

## Como adicionar um ADR novo

Quando eu tomar uma decisão que:
- foi difícil ou teve alternativas reais;
- vai ser difícil de desfazer;
- ou alguém (eu do futuro) vai estranhar;

eu adiciono uma seção `ADR-0XX` aqui com contexto, decisão, alternativas e consequências. Se uma decisão for revertida, **não apago**: marco como *"Substituída pelo ADR-0YY"*. A história também ensina.
