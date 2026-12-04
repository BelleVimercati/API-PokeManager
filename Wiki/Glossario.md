# 📖 Glossário

Termos do **domínio** (o universo Pokémon, como o sistema o entende) e termos **técnicos** que aparecem no projeto. Os links levam à página onde o termo é explicado com calma.

---

## 🎮 Domínio

| Termo | No código | Significado |
|---|---|---|
| **Treinador** | `Trainer` / tabela `trainers` | A pessoa que usa o sistema. Tem nome, e-mail opcional e especialidade opcional. |
| **Pokédex** | `/pokedex/search`, `IPokeApiGateway` | A enciclopédia de todas as espécies. No sistema, **é a PokéAPI**: não temos catálogo próprio. |
| **Espécie** | `pokedexId` | O "tipo de Pokémon" (Pikachu, Bulbasaur). Identificada pelo número na Pokédex nacional. |
| **Captura** | `Pokemon` / tabela `pokemons` | Um Pokémon específico que pertence a um treinador. Dois Pikachus capturados são duas capturas da mesma espécie. |
| **Time** | `/trainers/:id/team` | O conjunto de capturas de um treinador. Máximo de 6. |
| **Capturar** | `CapturePokemonUseCase` | Buscar a espécie na PokéAPI e registrar no time. |
| **Soltar** | `ReleasePokemonUseCase` | Remover uma captura do time, liberando a vaga. |
| **Tipos** | `types: string[]` | Elementos do Pokémon (`fire`, `water`, `grass`...). Cada um tem 1 ou 2; o primeiro é o **primário**. |
| **Stats** (atributos base) | `PokemonStats` | Os 6 números que definem a força da espécie: HP, Ataque, Defesa, Ataque Especial, Defesa Especial e Velocidade. |
| **Sprite** | `spriteUrl` | A imagem do Pokémon. Usamos a arte oficial (`official-artwork`). |
| **Nível** | `level` | Toda captura começa no 1. Ainda não existe forma de subir. |
| **Especialidade** | `specialty` | O tipo preferido do treinador (ex.: Elétrico). Informativo. |

### `id` vs `pokedexId`, que confunde fácil

```
Captura A: id = 3f2b...  pokedexId = 25  (Pikachu do Ash)
Captura B: id = 9a1c...  pokedexId = 25  (outro Pikachu do Ash)
Captura C: id = 77de...  pokedexId = 4   (Charmander da Misty)
```

- `id` → **qual captura** (único, UUID). Usado para soltar.
- `pokedexId` → **qual espécie** (repete).

---

## 🏗️ Arquitetura

| Termo | Significado | Página |
|---|---|---|
| **Clean Architecture** | Organização em camadas em que as regras de negócio não dependem de detalhes técnicos | [Clean Architecture](Clean-Architecture.md) |
| **Camada** | `domain`, `application`, `infrastructure`, `main` | [Clean Architecture](Clean-Architecture.md) |
| **Regra de Dependência** | Imports só apontam para dentro (em direção ao domínio) | [Clean Architecture](Clean-Architecture.md) |
| **Entidade** | Objeto do domínio com identidade (`Pokemon`, `Trainer`) | [Clean Architecture](Clean-Architecture.md) |
| **Caso de uso (use case)** | Uma ação do sistema, numa classe com `execute()` | [Clean Architecture](Clean-Architecture.md) |
| **DTO** (*Data Transfer Object*) | Objeto simples só para carregar dados entre camadas (ex.: `CapturePokemonDTO`) | |
| **Controller** | Traduz HTTP ↔ use case | [Clean Architecture](Clean-Architecture.md) |
| **Repositório** | Interface para acessar dados **nossos** como se fossem uma coleção | [Gateways e Repositórios](Gateways-e-Repositorios.md) |
| **Gateway** | Interface para acessar um **sistema externo** | [Gateways e Repositórios](Gateways-e-Repositorios.md) |
| **Camada anti-corrupção** (ACL) | Tradução que impede o modelo externo de "contaminar" o nosso | [Gateways e Repositórios](Gateways-e-Repositorios.md) |
| **Injeção de Dependência** (DI) | A classe recebe suas dependências de fora, pelo construtor | [Injeção de Dependências](Injecao-de-Dependencias-e-Factories.md) |
| **Inversão de Dependência** (DIP) | Alto nível e baixo nível dependem de abstrações (o "D" do SOLID) | [Clean Architecture](Clean-Architecture.md) |
| **Factory** | Função que monta um objeto com todas as dependências | [Injeção de Dependências](Injecao-de-Dependencias-e-Factories.md) |
| **Composition root** | O único lugar que monta tudo; aqui, a camada `main` | [Injeção de Dependências](Injecao-de-Dependencias-e-Factories.md) |
| **SOLID** | 5 princípios de design orientado a objetos | |

---

## 🌐 HTTP e API

| Termo | Significado | Página |
|---|---|---|
| **REST** | Estilo de API: URL = recurso, método HTTP = ação | [Endpoints](Referencia-dos-Endpoints.md) |
| **Middleware** | Função que roda no caminho da requisição (`req, res, next`) | [Validação](Validacao-com-Zod.md) |
| **Middleware de erro** | Middleware com 4 parâmetros que recebe os erros | [Tratamento de Erros](Tratamento-de-Erros.md) |
| **`next()`** | Passa para o próximo middleware; `next(erro)` pula para o de erro | [Validação](Validacao-com-Zod.md) |
| **Params / Query / Body** | `/trainers/:id` / `?name=x` / JSON do corpo | [Validação](Validacao-com-Zod.md) |
| **Schema** | Descrição do formato esperado de um dado (Zod) | [Validação](Validacao-com-Zod.md) |
| **Coerção** | Converter tipo antes de validar (`"1"` → `1`) | [Validação](Validacao-com-Zod.md) |
| **Envelope** | Resposta embrulhada em `{ data: ... }` | [Endpoints](Referencia-dos-Endpoints.md) |
| **OpenAPI / Swagger** | Especificação da API em JSON e a interface que a exibe (`/api/docs`) | |
| **Timeout** | Tempo máximo de espera por uma resposta | [PokéAPI](Integracao-com-a-PokeAPI.md) |
| **Slug** | Texto seguro para URL (`pikachu`) | [PokéAPI](Integracao-com-a-PokeAPI.md) |
| **Enumeração** | Descobrir recursos tentando ids; evitada respondendo 404 em vez de 403 | [Endpoints](Referencia-dos-Endpoints.md) |

---

## 🗄️ Banco de dados

| Termo | Significado | Página |
|---|---|---|
| **ORM** | Biblioteca que mapeia tabelas ↔ objetos (Prisma) | [Modelo de Dados](Modelo-de-Dados.md) |
| **Prisma Client** | Código TypeScript **gerado** a partir do `schema.prisma` | [Modelo de Dados](Modelo-de-Dados.md) |
| **Migration** | Arquivo versionado com uma mudança na estrutura do banco | [Migrations](Historico-das-Migrations.md) |
| **Shadow database** | Banco temporário que o `migrate dev` usa para calcular diferenças | [Migrations](Historico-das-Migrations.md) |
| **PK / FK** | Chave primária / chave estrangeira | [Modelo de Dados](Modelo-de-Dados.md) |
| **`ON DELETE CASCADE`** | Apagar o "pai" apaga os "filhos" | [Modelo de Dados](Modelo-de-Dados.md) |
| **Índice** | Estrutura que acelera buscas por uma coluna | [Modelo de Dados](Modelo-de-Dados.md) |
| **Transação** | Grupo de operações "tudo ou nada" (ACID) | [Concorrência](Concorrencia-na-Captura.md) |
| **ACID** | Atomicidade, Consistência, Isolamento, Durabilidade | [Concorrência](Concorrencia-na-Captura.md) |
| **Nível de isolamento** | Quanto uma transação "enxerga" das outras (Read Committed, Serializable...) | [Concorrência](Concorrencia-na-Captura.md) |
| **`SELECT ... FOR UPDATE`** | Trava as linhas lidas até o fim da transação | [Concorrência](Concorrencia-na-Captura.md) |
| **Lock pessimista / otimista** | Trava antes / verifica conflito no final | [Concorrência](Concorrencia-na-Captura.md) |
| **Race condition** | Resultado errado dependendo da ordem de operações concorrentes | [Concorrência](Concorrencia-na-Captura.md) |
| **Check-then-act / TOCTOU** | Checar e depois agir, com o estado mudando no meio | [Concorrência](Concorrencia-na-Captura.md) |
| **Phantom read** | Linha nova que "aparece" e que um lock de linha não impede | [Concorrência](Concorrencia-na-Captura.md) |
| **Expand and contract** | Migrar o banco em etapas compatíveis, sem perder dados | [Migrations](Historico-das-Migrations.md) |

---

## 🧪 Testes

| Termo | Significado | Página |
|---|---|---|
| **Teste unitário** | Testa uma unidade (aqui, um use case) isolada | [Testes](Testes.md) |
| **SUT** (*System Under Test*) | O objeto sendo testado; a variável `sut` nos testes | [Testes](Testes.md) |
| **Test double** | Qualquer substituto de uma dependência real | [Testes](Testes.md) |
| **Fake** | Implementação funcional simplificada (repositório em memória) | [Testes](Testes.md) |
| **Spy** | Registra como foi chamado (`vi.spyOn`) | [Testes](Testes.md) |
| **Stub / Mock** | Resposta pré-programada (`mockResolvedValue`) | [Testes](Testes.md) |
| **AAA** | Arrange, Act, Assert: a estrutura de um teste | [Testes](Testes.md) |
| **Cobertura** | Porcentagem do código executada pelos testes | [Testes](Testes.md) |

---

## 🛠️ Ferramentas

| Ferramenta | Para quê |
|---|---|
| **Node.js** | Executa JavaScript no servidor |
| **TypeScript** | JavaScript com tipos, checados em tempo de compilação |
| **tsx** | Roda TypeScript direto, sem compilar (usado no `dev`) |
| **tsc-alias** | Reescreve os imports `@domain/...` no JS compilado |
| **Express** | Framework HTTP (rotas, middlewares) |
| **Prisma** | ORM + migrations |
| **Zod** | Validação de dados com schemas |
| **Axios** | Cliente HTTP (chamadas à PokéAPI) |
| **Vitest** | Framework de testes |
| **ESLint** | Encontra problemas no código |
| **Prettier** | Formata o código |
| **Docker / Compose** | Empacota e sobe API + banco + pgAdmin |
| **pgAdmin** | Interface web para o PostgreSQL |
| **dotenv** | Carrega o `.env` em `process.env` |
