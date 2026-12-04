# 📊 Diagramas

Todos os diagramas do projeto em um lugar. Eles estão em **Mermaid**, uma linguagem de texto que o GitHub (e o VS Code, com extensão) desenha automaticamente. A vantagem sobre uma imagem é que o diagrama fica versionado no Git e é fácil de editar.

> 💡 Para editar e ver o resultado na hora: https://mermaid.live

---

## 1. Camadas e regra de dependência

As setas mostram **quem importa quem**. Todas apontam para o domínio. Detalhes em [Clean Architecture](Clean-Architecture.md).

```mermaid
flowchart TB
    subgraph main["🔧 main (composição)"]
        server[server.ts]
        factories[factories/]
    end

    subgraph infra["🌐 infrastructure (detalhes)"]
        routes[routes] --> controllers[controllers]
        middlewares[middlewares<br/>validateRequest, errorHandler]
        schemas[schemas Zod]
        prismaRepo[Prisma repositories]
        axiosGw[PokeApiAxiosGateway]
    end

    subgraph app["⚙️ application"]
        usecases[Use Cases]
    end

    subgraph domain["💎 domain"]
        entities[Entities]
        interfaces[Interfaces<br/>IPokemonRepository<br/>IPokeApiGateway]
        errors[Errors]
    end

    server --> routes
    factories --> controllers
    factories --> usecases
    factories --> prismaRepo
    factories --> axiosGw
    controllers --> usecases
    usecases --> interfaces
    usecases --> entities
    usecases --> errors
    prismaRepo -. implementa .-> interfaces
    axiosGw -. implementa .-> interfaces
```

O detalhe mais importante: `prismaRepo` e `axiosGw` apontam para as **interfaces** (eles as implementam), e não o contrário. É a Inversão de Dependência desenhada.

---

## 2. Montagem das dependências (factories)

O que `makeCaptureController()` constrói. Detalhes em [Injeção de Dependências](Injecao-de-Dependencias-e-Factories.md).

```mermaid
flowchart LR
    F[makeCaptureController] --> C[CaptureController]
    C --> UC1[CapturePokemonUseCase]
    C --> UC2[GetTrainerTeamUseCase]
    C --> UC3[ReleasePokemonUseCase]

    UC1 --> PR[(PrismaPokemonRepository)]
    UC1 --> TR[(PrismaTrainerRepository)]
    UC1 --> GW{{makePokeApiGateway}}
    UC2 --> PR
    UC2 --> TR
    UC3 --> PR
    UC3 --> TR

    GW -- "USE_EXTERNAL_API=false" --> MOCK[InMemoryPokemonGateway]
    GW -- "padrão" --> AX[PokeApiAxiosGateway]
```

---

## 3. Ciclo de vida de uma requisição no Express

A ordem dos `app.use` no [server.ts](../src/main/server.ts) define o caminho.

```mermaid
flowchart TD
    REQ([Requisição HTTP]) --> JSON[express.json<br/>parse do corpo]
    JSON -- JSON inválido --> EH
    JSON --> ROUTER{Alguma rota casou?}
    ROUTER -- não --> NF[Handler 404<br/>NotFoundError 'Rota']
    ROUTER -- sim --> VAL[validateRequest<br/>Zod]
    VAL -- inválido --> EH
    VAL -- ok --> CTRL[Controller]
    CTRL --> UC[Use Case]
    UC -- lança AppError --> EH
    UC -- ok --> RES([Resposta 2xx])
    NF --> EH[errorHandler]
    EH --> ERR([Resposta 4xx/5xx JSON])
```

---

## 4. Sequência: capturar um Pokémon (caminho feliz)

```mermaid
sequenceDiagram
    autonumber
    actor U as Cliente
    participant R as Route + validateRequest
    participant C as CaptureController
    participant UC as CapturePokemonUseCase
    participant TR as TrainerRepository
    participant PR as PokemonRepository
    participant GW as PokeApiGateway
    participant API as PokéAPI
    participant DB as PostgreSQL

    U->>R: POST /trainers/1/captures {name:"Pikachu"}
    R->>R: Zod: trainerId→1, name→"pikachu"
    R->>C: capture(req, res)
    C->>UC: execute({trainerId:1, pokemonName:"pikachu"})
    UC->>TR: findById(1)
    TR->>DB: SELECT trainer
    DB-->>TR: Ash
    UC->>PR: countByTrainerId(1)
    PR->>DB: SELECT COUNT(*)
    DB-->>PR: 2
    Note over UC: 2 < 6 → tem vaga
    UC->>GW: findByName("pikachu")
    GW->>API: GET /pokemon/pikachu (timeout 3s)
    API-->>GW: JSON da PokéAPI
    GW-->>UC: ExternalPokemonDetails (traduzido)
    UC->>UC: new Pokemon({ id: randomUUID(), level: 1, ... })
    UC->>PR: createIfTeamHasRoom(pokemon, 6)
    PR->>DB: BEGIN; SELECT ... FOR UPDATE; COUNT; INSERT; COMMIT
    DB-->>PR: ok
    PR-->>UC: true
    UC-->>C: Pokemon
    C-->>U: 201 { message, data }
```

### Os caminhos de erro da captura

```mermaid
flowchart TD
    A[POST /trainers/:id/captures] --> V{Zod válido?}
    V -- não --> E400[400 Dados inválidos]
    V -- sim --> T{Treinador existe?}
    T -- não --> E404T[404 Treinador não encontrado]
    T -- sim --> S{Time < 6?}
    S -- não --> E409a[409 Time cheio<br/>sem chamar a PokéAPI]
    S -- sim --> P{PokéAPI respondeu?}
    P -- timeout/5xx/rede --> E503[503 PokéAPI indisponível]
    P -- 404 --> E404P[404 Pokémon não encontrado]
    P -- ok --> L{Ainda cabe?<br/>transação com lock}
    L -- não --> E409b[409 Time cheio<br/>outra captura ocupou a vaga]
    L -- sim --> OK[201 Created]
```

---

## 5. Sequência: duas capturas simultâneas (o problema e a solução)

Detalhes em [Concorrência na Captura](Concorrencia-na-Captura.md). Cenário: o time tem **5** Pokémons e chegam duas capturas ao mesmo tempo.

### ❌ Sem lock (race condition)

```mermaid
sequenceDiagram
    participant A as Captura A
    participant DB as PostgreSQL
    participant B as Captura B

    A->>DB: COUNT → 5
    B->>DB: COUNT → 5
    Note over A,B: As duas acham que tem vaga
    A->>DB: INSERT (time = 6)
    B->>DB: INSERT (time = 7) 💥
```

### ✅ Com `SELECT ... FOR UPDATE`

```mermaid
sequenceDiagram
    participant A as Captura A
    participant DB as PostgreSQL
    participant B as Captura B

    A->>DB: BEGIN; SELECT trainer FOR UPDATE 🔒
    B->>DB: BEGIN; SELECT trainer FOR UPDATE
    Note over B,DB: B fica ESPERANDO o lock
    A->>DB: COUNT → 5
    A->>DB: INSERT (time = 6)
    A->>DB: COMMIT 🔓
    DB-->>B: lock liberado
    B->>DB: COUNT → 6
    Note over B: 6 >= 6 → não insere
    B->>DB: COMMIT
    B-->>B: retorna false → 409
```

---

## 6. Sequência: soltar um Pokémon

```mermaid
sequenceDiagram
    actor U as Cliente
    participant UC as ReleasePokemonUseCase
    participant TR as TrainerRepository
    participant PR as PokemonRepository

    U->>UC: DELETE /trainers/1/team/{uuid}
    UC->>TR: findById(1)
    alt treinador não existe
        UC-->>U: 404 Treinador não encontrado
    end
    UC->>PR: findById(uuid)
    alt não existe OU pokemon.trainerId ≠ 1
        UC-->>U: 404 Pokémon não encontrado no time deste treinador
    end
    UC->>PR: delete(uuid)
    UC-->>U: 204 No Content
```

---

## 7. Modelo Entidade-Relacionamento

Detalhes em [Modelo de Dados](Modelo-de-Dados.md).

```mermaid
erDiagram
    trainers ||--o{ pokemons : "captura (0 a 6)"

    trainers {
        SERIAL id PK
        VARCHAR_100 nome "NOT NULL"
        VARCHAR_150 email "UNIQUE, nullable"
        VARCHAR_100 especialidade "nullable"
    }

    pokemons {
        UUID id PK
        INTEGER pokedex_id "nº na Pokédex nacional"
        VARCHAR_100 name
        TEXT_ARRAY types
        VARCHAR_255 sprite_url "nullable"
        INTEGER level "default 1"
        INTEGER hp
        INTEGER attack
        INTEGER defense
        INTEGER special_attack
        INTEGER special_defense
        INTEGER speed
        TIMESTAMP captured_at "default now()"
        INTEGER trainer_id FK "ON DELETE CASCADE"
    }
```

> O limite "0 a 6" **não** está no banco (não existe uma constraint para isso). É uma regra de negócio garantida pela aplicação com a transação. Veja [Concorrência na Captura](Concorrencia-na-Captura.md#alternativas-que-considerei).

---

## 8. Hierarquia de erros

Detalhes em [Tratamento de Erros](Tratamento-de-Erros.md).

```mermaid
classDiagram
    Error <|-- AppError
    AppError <|-- NotFoundError
    AppError <|-- ConflictError
    AppError <|-- ServiceUnavailableError
    AppError <|-- UnauthorizedError

    class AppError {
        +message: string
        +statusCode: number = 400
        +details?: unknown
    }
    class NotFoundError { statusCode = 404 }
    class ConflictError { statusCode = 409 }
    class ServiceUnavailableError { statusCode = 503 }
    class UnauthorizedError { statusCode = 401 }
```
