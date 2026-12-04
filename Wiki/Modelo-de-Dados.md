# 🗄️ Modelo de Dados

## A decisão principal: o banco **não** é uma Pokédex

A primeira coisa a lembrar sobre o banco deste projeto:

> O banco guarda **treinadores** e **Pokémons capturados**. Ele **não** guarda o catálogo de todos os Pokémons existentes.

O catálogo (todos os mais de 1000 Pokémons, com tipos, stats e imagens) já existe e é mantido pela [PokéAPI](https://pokeapi.co/). Copiar tudo para o nosso banco significaria:
- manter os dados sincronizados quando sai uma geração nova;
- ocupar espaço com dados que ninguém capturou;
- duplicar a responsabilidade de outro sistema.

Então cada linha da tabela `pokemons` é **uma captura**: "o treinador X tem um Pikachu, capturado em tal data, com estes stats". Se dois treinadores capturam Pikachu, ou se o mesmo treinador captura dois, são **linhas diferentes**, cada uma com seu próprio `id`.

Nem sempre foi assim: no começo a tabela era um catálogo local. A mudança está em [Histórico das Migrations](Historico-das-Migrations.md).

---

## As tabelas

### `trainers`

| Coluna | Tipo | Regras | No código (Prisma) |
|---|---|---|---|
| `id` | `SERIAL` | PK, autoincremento | `id Int @id @default(autoincrement())` |
| `nome` | `VARCHAR(100)` | obrigatório | `name String @map("nome")` |
| `email` | `VARCHAR(150)` | **único**, opcional | `email String? @unique` |
| `especialidade` | `VARCHAR(100)` | opcional | `specialty String? @map("especialidade")` |

### `pokemons` (capturas)

| Coluna | Tipo | Regras | Observação |
|---|---|---|---|
| `id` | `UUID` | PK | Identifica **esta captura** |
| `pokedex_id` | `INTEGER` | obrigatório | Número na Pokédex nacional (Pikachu = 25) |
| `name` | `VARCHAR(100)` | obrigatório | Sempre minúsculo (`pikachu`) |
| `types` | `TEXT[]` | | **Array** do Postgres: `{grass,poison}` |
| `sprite_url` | `VARCHAR(255)` | opcional | URL da arte oficial |
| `level` | `INTEGER` | default `1` | |
| `hp`, `attack`, `defense`, `special_attack`, `special_defense`, `speed` | `INTEGER` | obrigatórios | Stats base, copiados da PokéAPI |
| `captured_at` | `TIMESTAMP(3)` | default `now()` | Ordena o time |
| `trainer_id` | `INTEGER` | **FK obrigatória**, indexada | `ON DELETE CASCADE` |

---

## Conceitos aplicados

### Chave primária: `SERIAL` no treinador, `UUID` na captura

As duas tabelas usam estratégias diferentes, e de propósito:

| | `SERIAL` (inteiro sequencial) | `UUID` |
|---|---|---|
| Exemplo | `1`, `2`, `3` | `3f2b8c1e-7a4d-4c2e-9b1a-2d5e6f7a8b9c` |
| Quem gera | O banco, no `INSERT` | Pode ser a **aplicação**, antes do `INSERT` |
| Legível | ✅ fácil de digitar numa URL | ❌ longo |
| Adivinhável | ❌ dá para chutar `/trainers/2`, `/3`... | ✅ impossível de chutar |
| Tamanho | 4 bytes | 16 bytes |

- **Treinador = `SERIAL`:** o id aparece em todas as URLs (`/trainers/1/team`). Ser curto e legível ajuda muito em testes e na demonstração.
- **Pokémon = `UUID`:** o `CapturePokemonUseCase` gera o id com `randomUUID()` **antes** de salvar. Assim a entidade já nasce completa, com id, e o use case não depende do banco para saber qual id ela terá. Isso também facilita o repositório em memória e os testes.

> O schema também tem `@default(uuid())`, como rede de segurança caso algum dia uma captura seja criada sem id. Na prática, o id sempre vem da aplicação.

### `@map` e `@@map`: código em inglês, banco em português

A tabela `trainers` nasceu com colunas em português (`nome`, `especialidade`) na época do SQL puro. Em vez de renomear as colunas (e quebrar o que existia), o Prisma faz a ponte:

```prisma
name      String  @map("nome")            // no código: trainer.name   | no banco: nome
specialty String? @map("especialidade")
@@map("trainers")                         // model Trainer ↔ tabela trainers
```

Nas colunas novas da tabela `pokemons`, o `@map` traduz **camelCase → snake_case** (`specialAttack` ↔ `special_attack`), que é a convenção do Postgres.

### Chave estrangeira com `ON DELETE CASCADE`

```prisma
trainer Trainer @relation(fields: [trainerId], references: [id], onDelete: Cascade)
```

- A **FK** garante, no nível do banco, que não existe captura apontando para um treinador inexistente. Se tentar, o Prisma lança `P2003`, que o `PrismaErrorMapper` converte em 400.
- O **`CASCADE`** diz: se um treinador for apagado, suas capturas são apagadas junto. Faz sentido porque uma captura **não existe sem dono**.
- Antes era `SET NULL` (a captura ficava "órfã"). Mudou quando a captura passou a ser obrigatoriamente de alguém.

> Hoje não existe endpoint de apagar treinador, mas a regra já está no banco para quando existir.

### Índice em `trainer_id`

```prisma
@@index([trainerId])
```

As consultas mais frequentes da tabela `pokemons` são **por treinador**: `findByTrainerId` (ver o time) e `countByTrainerId` (checar o limite). Sem índice, o Postgres leria a tabela inteira (*sequential scan*) a cada captura. Com o índice, ele vai direto às linhas daquele treinador.

> 💡 O Postgres **não** cria índice automaticamente para colunas de FK (só para PK e `UNIQUE`). Por isso o índice precisa ser declarado.

### `UNIQUE` no e-mail, mas e-mail opcional

`email String? @unique`: o e-mail é opcional, mas, **se** informado, não pode repetir. No Postgres, vários `NULL` não violam o `UNIQUE` (`NULL` não é igual a `NULL`), então vários treinadores podem ficar sem e-mail.

O `UNIQUE` é a **garantia final**. O use case também checa com `findByEmail` antes, para dar uma mensagem amigável, mas só a constraint do banco resolve o caso de dois cadastros simultâneos com o mesmo e-mail. Veja [Tratamento de Erros](Tratamento-de-Erros.md).

### Array nativo (`TEXT[]`) para os tipos

Um Pokémon tem 1 ou 2 tipos. Opções que existiam:

| Opção | Prós | Contras |
|---|---|---|
| Duas colunas `type1`, `type2` | Simples | E se um dia tiver 3? `type2` vive nulo |
| Tabela `pokemon_types` (N:N) | Normalizado, "correto" | JOIN em toda consulta, complexidade sem benefício aqui |
| **`TEXT[]` (array do Postgres)** ✅ | Uma coluna, ordem preservada, `String[]` no Prisma | Específico do Postgres |

Como os tipos são só **lidos** (vêm da PokéAPI e nunca são editados ou filtrados), o array é o mais simples.

### Stats em colunas, não em JSON

Os stats poderiam ser uma coluna `JSONB` (`{"hp":35,...}`). Escolhi **colunas separadas** porque:
- os 6 stats são **fixos** e conhecidos;
- cada um tem tipo garantido (`INTEGER NOT NULL`);
- dá para ordenar e filtrar fácil (`ORDER BY speed DESC`), por exemplo num ranking futuro.

A entidade agrupa tudo em `stats: PokemonStats`, e o repositório faz o "achata/desachata" (`toData` / `toEntity`).

### Snapshot no momento da captura

Os stats e tipos são **copiados** da PokéAPI na hora da captura. Se a PokéAPI mudar o stat do Pikachu amanhã, os Pikachus já capturados continuam com o valor antigo. Isso é intencional: a captura é um **registro histórico** daquele momento. Também significa que ver o time não depende da PokéAPI estar no ar.

---

## O `schema.prisma` linha a linha

```prisma
generator client {
  provider     = "prisma-client"        // gerador novo do Prisma (não o "prisma-client-js")
  output       = "../generated/prisma"  // onde o código gerado vai parar
  moduleFormat = "cjs"                  // o projeto compila para CommonJS
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")        // lê do .env
}
```

Por causa do `output`, os imports são de `generated/prisma/client`, **não** de `@prisma/client`. Já confundi isso.

| Sintaxe | Significado |
|---|---|
| `String?` | pode ser `NULL` |
| `@id` | chave primária |
| `@default(...)` | valor padrão (`autoincrement()`, `uuid()`, `now()`) |
| `@db.VarChar(100)` | tipo exato no Postgres (sem isso, `String` vira `TEXT`) |
| `@db.Uuid` | coluna do tipo `UUID` nativo |
| `Pokemon[]` em `Trainer` | lado "muitos" da relação: não vira coluna, é só para navegar no Prisma |

---

## 🧠 Perguntas para me testar

<details>
<summary>Por que a tabela <code>pokemons</code> não é um catálogo?</summary>

Porque o catálogo já existe na PokéAPI. Cada linha da nossa tabela é uma **captura** de um treinador, um registro do momento em que ele pegou aquele Pokémon.
</details>

<details>
<summary>Por que o id do treinador é <code>SERIAL</code> e o do Pokémon é <code>UUID</code>?</summary>

O treinador aparece nas URLs, e um número curto é prático. O Pokémon tem o id gerado pela aplicação antes do INSERT (`randomUUID()`), então a entidade nasce completa sem depender do banco.
</details>

<details>
<summary>Por que existe <code>@@index([trainerId])</code>?</summary>

Porque o time é sempre consultado e contado por treinador, e o Postgres não cria índice automático para FK.
</details>

<details>
<summary>O que acontece com os Pokémons se o treinador for apagado?</summary>

São apagados junto, por causa do `ON DELETE CASCADE`.
</details>

<details>
<summary>Por que checar o e-mail no use case se já existe <code>UNIQUE</code> no banco?</summary>

O use case dá uma mensagem amigável no caso comum. O `UNIQUE` garante a regra mesmo com dois cadastros simultâneos, que passariam juntos pela checagem do use case.
</details>
