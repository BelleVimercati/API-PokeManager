# 🏗️ Clean Architecture

## O conceito

A **Clean Architecture** (Arquitetura Limpa) foi proposta por Robert C. Martin, o "Uncle Bob". A ideia central cabe numa frase:

> **As regras de negócio não devem depender de detalhes técnicos.**

"Detalhe técnico" é tudo que poderia ser trocado sem que o *negócio* mudasse: o framework HTTP (Express), o banco (PostgreSQL), o ORM (Prisma), a biblioteca de requisições (Axios). A regra "um treinador tem no máximo 6 Pokémons" continua valendo se eu trocar o Express pelo Fastify ou o Postgres pelo MongoDB. Então ela não deveria estar *misturada* com o código do Express ou do Postgres.

O código é organizado em **camadas concêntricas**, como uma cebola:

```
        ┌──────────────────────────────────────┐
        │  main (composição)                   │
        │  ┌────────────────────────────────┐  │
        │  │ infrastructure (detalhes)      │  │
        │  │  ┌──────────────────────────┐  │  │
        │  │  │ application (use cases)  │  │  │
        │  │  │  ┌────────────────────┐  │  │  │
        │  │  │  │ domain (regras)    │  │  │  │
        │  │  │  └────────────────────┘  │  │  │
        │  │  └──────────────────────────┘  │  │
        │  └────────────────────────────────┘  │
        └──────────────────────────────────────┘
```

### A Regra de Dependência

> **As dependências (os `import`s) só podem apontar para dentro.**

- O `domain` não importa nada das outras camadas.
- O `application` importa só do `domain`.
- O `infrastructure` importa do `application` e do `domain`.
- O `main` importa de todo mundo, porque é ele que monta tudo.

Para conferir no código: abro qualquer arquivo de `src/domain/` e não deve ter nenhum `import` de `express`, `axios`, `zod` ou `generated/prisma`. Se tiver, quebrei a regra.

---

## Por que usei aqui

Para um CRUD pequeno, Clean Architecture pode parecer exagero (muitos arquivos e interfaces). No PokéManager, ela se pagou em momentos bem concretos:

1. **Troquei o banco duas vezes sem mexer nos use cases.** O projeto começou com repositório **em memória**, passou para **`pg` (SQL puro)** e depois para **Prisma**. Nas três versões, o `CapturePokemonUseCase` continuou igual. Só mudou a linha da factory que cria o repositório.
2. **A PokéAPI tem uma versão falsa.** Como o use case depende da interface `IPokeApiGateway`, posso entregar o `InMemoryPokemonGateway` (3 Pokémons fixos) no lugar da PokéAPI real, tanto nos testes quanto com `USE_EXTERNAL_API=false`.
3. **Os testes não precisam de banco nem de internet.** Rodam em milissegundos com repositórios em memória. Veja [Testes](Testes.md).
4. **Cada coisa tem um lugar óbvio.** "Onde fica a regra do limite de 6?" No use case. "Onde fica a validação de e-mail?" No schema Zod da camada HTTP. "Onde fica o SQL?" No repositório Prisma.

E foi uma exigência da disciplina 🙂, o que também conta.

---

## As camadas no projeto

### 1. `domain/`: o coração

**O que é:** as regras e os conceitos do negócio, em TypeScript puro.

| Pasta | O que tem | Exemplo |
|---|---|---|
| `entities/` | As "coisas" do negócio | [Pokemon.ts](../src/domain/entities/Pokemon.ts), [Trainer.ts](../src/domain/entities/Trainer.ts) |
| `repositories/` | **Interfaces** (contratos) de persistência | [IPokemonRepository.ts](../src/domain/repositories/IPokemonRepository.ts) |
| `gateways/` | **Interfaces** de serviços externos | [IPokeApiGateway.ts](../src/domain/gateways/IPokeApiGateway.ts) |
| `errors/` | Erros que fazem sentido para o negócio | `NotFoundError`, `ConflictError` |

O ponto mais importante: o domínio define **interfaces**, não implementações. Ele diz *"eu preciso de alguém que saiba `findById`"*, mas não sabe nem quer saber se esse alguém usa Prisma, SQL ou um array.

> 💡 Isso é o **Princípio da Inversão de Dependência** (o "D" do SOLID): módulos de alto nível (regras) não dependem de módulos de baixo nível (banco). Os dois dependem de uma **abstração** (a interface). E quem é dono da abstração é o domínio.

As entidades usam um padrão simples: um objeto `props` privado e **getters** públicos. Sem *setters*, ninguém altera um `Pokemon` depois de criado (por exemplo, `pokemon.trainerId = 99` não compila). Para "alterar", cria-se uma nova instância, como o `UpdateTrainerUseCase` faz.

### 2. `application/`: os casos de uso

**O que é:** cada **ação que o usuário pode fazer** no sistema vira uma classe com um método `execute`.

```
use-cases/
├── Pokedex/   SearchPokedexUseCase
├── Capture/   CapturePokemonUseCase, GetTrainerTeamUseCase, ReleasePokemonUseCase
└── Trainer/   CreateTrainerUseCase, ListTrainersUseCase, GetTrainerByIdUseCase, UpdateTrainerUseCase
```

Um use case **orquestra**: busca coisas nos repositórios, aplica regras e decide o que salvar. Lendo o [CapturePokemonUseCase](../src/application/use-cases/Capture/CapturePokemonUseCase.ts) de cima a baixo, dá para entender a captura inteira sem saber nada de HTTP ou SQL:

```ts
// 1. Treinador existe?
// 2. Time já tem 6?
// 3. Busca na PokéAPI
// 4. Salva (revalidando o limite de forma atômica)
```

Os use cases recebem as dependências **pelo construtor** e com o tipo da **interface**:

```ts
constructor(
  private readonly pokemonRepository: IPokemonRepository,   // interface, não PrismaPokemonRepository
  private readonly trainerRepository: IPgTrainerRepository,
  private readonly pokeApiGateway: IPokeApiGateway,
) {}
```

**Uma classe por caso de uso** (em vez de um `PokemonService` gigante com 10 métodos) deixa cada arquivo pequeno, com uma responsabilidade (o "S" do SOLID), e fácil de testar isoladamente.

### 3. `infrastructure/`: os detalhes

**O que é:** tudo que conversa com o "mundo de fora".

| Pasta | Responsabilidade |
|---|---|
| `http/controllers/` | Traduzem **HTTP → use case → HTTP** |
| `http/routes/` | Ligam URL + método a um controller |
| `http/schemas/` | Schemas Zod (formato da entrada) |
| `http/middlewares/` | `validateRequest` e `errorHandler` |
| `http/docs/` | `openapi.json` (Swagger) |
| `database/prisma/` | Implementações reais dos repositórios |
| `database/in-memory/` | Implementações em memória (testes) |
| `providers/` | Implementações do gateway da PokéAPI (Axios e mock) |

O **controller** é propositalmente "burro". Olhe o [CaptureController](../src/infrastructure/http/controllers/CaptureController.ts):

1. tira os dados de `req.params` / `req.body`;
2. chama `useCase.execute(...)`;
3. formata a resposta (`toResponse`) e escolhe o status HTTP.

Ele não tem nenhum `if` de regra de negócio. Se um dia existir uma CLI ou um job que também capture Pokémons, ele chama o mesmo use case.

> 💡 O `toResponse` do controller é importante: ele decide **o que a API expõe**. A entidade pode ter campos internos que não devem ir para o JSON. Separar entidade de resposta evita vazar dados sem querer.

### 4. `main/`: a composição

**O que é:** o ponto de entrada ([server.ts](../src/main/server.ts)) e as **factories**, que montam o quebra-cabeça: criam o repositório Prisma, entregam para o use case e entregam o use case para o controller.

É a **única** camada que conhece as classes concretas. Está detalhada em [Injeção de Dependências e Factories](Injecao-de-Dependencias-e-Factories.md).

---

## O caminho de uma requisição

```
HTTP  POST /api/v1/trainers/1/captures  { "name": "Pikachu" }
 │
 ▼
[infrastructure/http] route ──► validateRequest (Zod) ──► CaptureController.capture
                                                             │
 ┌───────────────────────────────────────────────────────────┘
 ▼
[application] CapturePokemonUseCase.execute({ trainerId: 1, pokemonName: 'pikachu' })
 │      usa as interfaces ──► IPgTrainerRepository, IPokemonRepository, IPokeApiGateway
 ▼
[infrastructure] PrismaTrainerRepository / PrismaPokemonRepository / PokeApiAxiosGateway
 │
 ▼
PostgreSQL / PokéAPI
```

Na volta, o use case devolve uma entidade `Pokemon`, e o controller a transforma em JSON com status `201`. Se algo falhar no meio, um erro é lançado e o `errorHandler` responde (veja [Tratamento de Erros](Tratamento-de-Erros.md)).

---

## Pontos de atenção (o que eu aprendi)

- **Os erros moram no domínio, mas carregam `statusCode` HTTP.** É um atalho pragmático: o "puro" seria o domínio lançar `TeamFullError` sem status e a camada HTTP mapear para 409. Para o tamanho do projeto, colocar o status no erro simplifica muito. Mas é bom saber que é uma pequena concessão.
- **O nome `IPgTrainerRepository` ficou da época do `pg`.** A interface não tem nada de Postgres; a implementação atual é Prisma. O nome ideal seria `ITrainerRepository`. Está no [Roadmap](Roadmap.md).
- **`createIfTeamHasRoom` é um método "com regra" no repositório.** Parece que a regra vazou para a infraestrutura, mas não vazou: quem decide o limite (`MAX_TEAM_SIZE`) continua sendo o use case. O repositório só oferece uma operação **atômica** "conte e insira se couber". O motivo está em [Concorrência na Captura](Concorrencia-na-Captura.md).
- **Clean Architecture tem custo.** Para adicionar um campo, mexo na entidade, no schema do Prisma, no `toEntity`, no `toData`, no `toResponse` e no schema Zod. É o preço do desacoplamento.

---

## 🧠 Perguntas para me testar

<details>
<summary>Qual é a Regra de Dependência?</summary>

Os imports só apontam para dentro: `main → infrastructure → application → domain`. O domínio não importa nada de fora.
</details>

<details>
<summary>Por que o use case recebe <code>IPokemonRepository</code> e não <code>PrismaPokemonRepository</code>?</summary>

Para não depender de um detalhe técnico. Assim posso passar o repositório em memória nos testes ou trocar o Prisma por outra coisa sem alterar o use case. É a Inversão de Dependência.
</details>

<details>
<summary>Onde colocar uma regra nova como "treinador não pode capturar Pokémon lendário"?</summary>

No use case de captura (camada `application`), consultando os dados que o gateway devolve. Nunca no controller nem no repositório.
</details>

<details>
<summary>Por que o controller não tem <code>if</code> de regra de negócio?</summary>

Porque HTTP é só *uma* das formas de acionar o sistema. A regra no use case vale para qualquer entrada (HTTP, CLI, fila, teste).
</details>

---

📚 **Para ler mais:** [The Clean Architecture, de Uncle Bob](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
