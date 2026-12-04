# 🌐 Referência dos Endpoints

> ⚠️ Esta página descreve a Entrega 2. As rotas mudaram na Entrega 3: veja [Autenticação e Segurança](Autenticacao-e-Seguranca.md) e o Swagger.

**Base URL:** `http://localhost:3333/api/v1`
**Swagger interativo:** `http://localhost:3333/api/docs`

O Swagger é ótimo para *testar*. Esta página complementa com **as regras por trás de cada rota** e **quais erros cada uma pode dar, e por quê**.

---

## Conceitos de REST aplicados

Antes das rotas, os conceitos que guiaram o desenho delas.

### Recursos e hierarquia

Em REST, a URL identifica um **recurso** (substantivo) e o método HTTP diz a **ação** (verbo). Não existe `/createTrainer` nem `/capturePokemon`.

Os Pokémons capturados **pertencem** a um treinador, e a URL reflete isso:

```
/trainers                         → coleção de treinadores
/trainers/1                       → um treinador
/trainers/1/team                  → o time DESSE treinador
/trainers/1/team/{pokemonId}      → um Pokémon do time DESSE treinador
/trainers/1/captures              → o ato de capturar para ESSE treinador
```

Isso tem um efeito de segurança: para soltar um Pokémon, preciso dizer de **qual treinador** ele é. O use case confere se ele realmente pertence a esse treinador.

> 💡 `captures` é um substantivo que representa um **evento** (a captura). Fazer `POST /captures` cria uma captura, e o resultado aparece em `/team`. É um padrão comum quando a ação tem regras próprias e não é só "inserir no time".

### Métodos e status codes

| Método | Significado | Status de sucesso no projeto |
|---|---|---|
| `GET` | Ler, sem efeito colateral | `200 OK` |
| `POST` | Criar | `201 Created` |
| `PUT` | Atualizar | `200 OK` |
| `DELETE` | Remover | `204 No Content` (sem corpo) |

> 📝 **PUT vs PATCH:** pelo padrão REST, `PUT` substitui o recurso **inteiro** e `PATCH` altera **parcialmente**. O nosso `PUT /trainers/:id` aceita campos parciais (via `.partial()` no Zod), então se comporta como um `PATCH`. Foi o que o enunciado pediu, mas é bom saber a diferença.

### Versionamento: `/api/v1`

O `v1` na URL permite, no futuro, lançar um `/api/v2` com mudanças incompatíveis sem quebrar quem usa a v1.

### Envelope de resposta

Todas as respostas de sucesso com corpo vêm dentro de `data`:

```json
{ "message": "Trainer created successfully", "data": { ... } }
```

Assim o formato é previsível e dá para adicionar metadados (`message`, ou `pagination` no futuro) sem quebrar o cliente. Erros sempre vêm com `{ "status": "error", "message": ... }`. Veja [Tratamento de Erros](Tratamento-de-Erros.md).

---

## 📖 Pokédex

### `GET /pokedex/search?name={nome}`

Consulta um Pokémon **direto na PokéAPI**. Não grava nada no banco.

**Validação** (`searchPokedexQuerySchema`):

| Campo | Onde | Regras |
|---|---|---|
| `name` | query | obrigatório; `trim`; mínimo 1 caractere; convertido para **minúsculas** |

**Exemplo:**
```bash
curl "http://localhost:3333/api/v1/pokedex/search?name=Pikachu"
```

**`200 OK`**
```json
{
  "data": {
    "pokedexId": 25,
    "name": "pikachu",
    "types": ["electric"],
    "spriteUrl": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png",
    "baseExperience": 112,
    "height": 4,
    "weight": 60,
    "stats": { "hp": 35, "attack": 55, "defense": 40, "specialAttack": 50, "specialDefense": 50, "speed": 90 }
  }
}
```

> `height` está em **decímetros** e `weight` em **hectogramas**, como a PokéAPI devolve. Pikachu: 4 dm = 40 cm, 60 hg = 6 kg.

**Erros:**

| Status | Quando |
|---|---|
| `400` | `name` ausente ou vazio |
| `404` | Pokémon não existe na PokéAPI |
| `503` | PokéAPI fora do ar, lenta (> 3s) ou sem internet |

---

## 👤 Treinadores

### `POST /trainers`

Cadastra um treinador.

**Validação** (`createTrainerSchema`):

| Campo | Regras |
|---|---|
| `name` | **obrigatório**; `trim`; 3 a 100 caracteres |
| `email` | opcional; formato de e-mail válido; até 150 caracteres; **único** |
| `specialty` | opcional; `trim`; 1 a 100 caracteres |

Campos não listados no schema são **descartados** (o Zod remove chaves desconhecidas por padrão). Mandar `"id": 99` não tem efeito.

```bash
curl -X POST http://localhost:3333/api/v1/trainers \
  -H "Content-Type: application/json" \
  -d '{ "name": "Ash Ketchum", "email": "ash@pokemon.com", "specialty": "Elétrico" }'
```

**`201 Created`**
```json
{
  "message": "Trainer created successfully",
  "data": { "id": 1, "name": "Ash Ketchum", "email": "ash@pokemon.com", "specialty": "Elétrico" }
}
```

**Erros:**

| Status | Quando |
|---|---|
| `400` | Falha de validação, ou JSON malformado |
| `409` | Já existe treinador com esse e-mail |

### `GET /trainers`

Lista todos os treinadores, ordenados por `id`.

**`200 OK`** → `{ "data": [ { "id": 1, "name": "...", "email": "...", "specialty": "..." } ] }`

Sem validação, porque a rota não recebe entrada.

### `GET /trainers/:id`

| Campo | Onde | Regras |
|---|---|---|
| `id` | params | convertido para número (`z.coerce`); inteiro; positivo |

**`200 OK`** → `{ "message": "Trainer retrieved successfully", "data": { ... } }`

| Status | Quando |
|---|---|
| `400` | `id` não numérico, decimal ou ≤ 0 (`/trainers/abc`, `/trainers/1.5`, `/trainers/0`) |
| `404` | Treinador não existe |

### `PUT /trainers/:id`

Atualiza **apenas os campos enviados**. Os outros mantêm o valor atual.

**Validação:** `trainerIdParamsSchema` + `updateTrainerSchema` (= `createTrainerSchema.partial()` + **pelo menos um campo**).

```bash
curl -X PUT http://localhost:3333/api/v1/trainers/1 \
  -H "Content-Type: application/json" \
  -d '{ "specialty": "Água" }'
```

**`200 OK`** → `{ "message": "Trainer updated successfully", "data": { ... } }`

| Status | Quando |
|---|---|
| `400` | `id` inválido, corpo vazio `{}` ou campo inválido |
| `404` | Treinador não existe |
| `409` | O novo e-mail já pertence a **outro** treinador |

> Mandar o **próprio** e-mail atual não dá 409: o use case só checa se o e-mail mudou e se o dono é outro.

---

## 🎒 Captura e time

### `POST /trainers/:trainerId/captures`

Captura um Pokémon: busca os dados na PokéAPI e salva no time do treinador. Fluxo completo em [Diagramas](Diagramas.md#4-sequência-capturar-um-pokémon-caminho-feliz).

**Validação:**

| Campo | Onde | Regras |
|---|---|---|
| `trainerId` | params | número inteiro positivo |
| `name` | body | obrigatório; `trim`; mín. 1; minúsculas |

```bash
curl -X POST http://localhost:3333/api/v1/trainers/1/captures \
  -H "Content-Type: application/json" \
  -d '{ "name": "Bulbasaur" }'
```

**`201 Created`**
```json
{
  "message": "Pokemon captured successfully",
  "data": {
    "id": "3f2b8c1e-7a4d-4c2e-9b1a-2d5e6f7a8b9c",
    "pokedexId": 1,
    "name": "bulbasaur",
    "types": ["grass", "poison"],
    "spriteUrl": "https://.../official-artwork/1.png",
    "level": 1,
    "stats": { "hp": 45, "attack": 49, "defense": 49, "specialAttack": 65, "specialDefense": 65, "speed": 45 },
    "trainerId": 1,
    "capturedAt": "2026-10-13T20:00:00.000Z"
  }
}
```

> O `id` (UUID) identifica **esta captura**. O `pokedexId` identifica a **espécie**. Para soltar, uso o `id`.

**Erros (na ordem em que são checados):**

| # | Status | Quando |
|---|---|---|
| 1 | `400` | Validação falhou |
| 2 | `404` | Treinador não existe |
| 3 | `409` | Time já tem 6 Pokémons (**sem** chamar a PokéAPI) |
| 4 | `503` | PokéAPI indisponível |
| 5 | `404` | Pokémon não existe na PokéAPI |
| 6 | `409` | Outra captura simultânea ocupou a última vaga ([Concorrência](Concorrencia-na-Captura.md)) |

A ordem não é por acaso: as checagens **baratas** (banco local) vêm antes da **cara** (rede externa).

### `GET /trainers/:trainerId/team`

Lista o time atual, do mais antigo para o mais recente (`ORDER BY captured_at ASC`).

**`200 OK`** → `{ "data": [ { ...mesmo formato da captura... } ] }`

| Status | Quando |
|---|---|
| `400` | `trainerId` inválido |
| `404` | Treinador não existe |

Um treinador **sem** Pokémons recebe `200` com `data: []`, e não `404`. A coleção existe, só está vazia.

### `DELETE /trainers/:trainerId/team/:pokemonId`

Solta um Pokémon, liberando a vaga no time.

| Campo | Onde | Regras |
|---|---|---|
| `trainerId` | params | número inteiro positivo |
| `pokemonId` | params | **UUID** válido |

**`204 No Content`**: sem corpo. Não há o que devolver; o recurso deixou de existir.

| Status | Quando |
|---|---|
| `400` | `trainerId` inválido ou `pokemonId` não é UUID |
| `404` | Treinador não existe |
| `404` | Pokémon não existe **ou pertence a outro treinador** |

> 🔐 **Por que 404 e não 403 quando o Pokémon é de outro treinador?** Um `403 Forbidden` confirmaria que *aquele id existe*. Com 404, quem tenta não consegue nem descobrir se o Pokémon existe. Isso evita **enumeração de recursos**. Veja [Decisões Técnicas](Decisoes-Tecnicas.md).

---

## 🚫 Qualquer outra rota

Rotas inexistentes (`GET /api/v1/batata`) respondem **`404`** em JSON:

```json
{ "status": "error", "message": "Rota não encontrada" }
```

Sem isso, o Express responderia com uma página **HTML** padrão, o que é estranho para uma API JSON.

---

## Resumo rápido

| Método | Rota | Sucesso | Erros possíveis |
|---|---|---|---|
| GET | `/pokedex/search?name=` | 200 | 400, 404, 503 |
| POST | `/trainers` | 201 | 400, 409 |
| GET | `/trainers` | 200 | — |
| GET | `/trainers/:id` | 200 | 400, 404 |
| PUT | `/trainers/:id` | 200 | 400, 404, 409 |
| POST | `/trainers/:trainerId/captures` | 201 | 400, 404, 409, 503 |
| GET | `/trainers/:trainerId/team` | 200 | 400, 404 |
| DELETE | `/trainers/:trainerId/team/:pokemonId` | 204 | 400, 404 |

E qualquer rota pode dar `500` se acontecer um erro inesperado (bug).

---

## 🧠 Perguntas para me testar

<details>
<summary>Por que o DELETE retorna 204 e não 200?</summary>

204 significa "deu certo e não há conteúdo para devolver". Depois de apagar, não existe recurso para retornar.
</details>

<details>
<summary>Treinador sem Pokémons: <code>GET /team</code> dá 404 ou 200?</summary>

200 com lista vazia. O 404 é só quando o **treinador** não existe.
</details>

<details>
<summary>Por que o time cheio é checado antes de chamar a PokéAPI?</summary>

Para não gastar uma chamada externa (lenta, que pode falhar) numa captura que seria recusada de qualquer jeito.
</details>

<details>
<summary>Qual a diferença entre <code>id</code> e <code>pokedexId</code> numa captura?</summary>

`id` (UUID) identifica aquela captura específica. `pokedexId` é o número da espécie na Pokédex. Dois Pikachus capturados têm o mesmo `pokedexId` e `id`s diferentes.
</details>
