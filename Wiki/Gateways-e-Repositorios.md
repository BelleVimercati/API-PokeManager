# 🔌 Gateways e Repositórios

No domínio existem duas pastas de interfaces que parecem fazer a mesma coisa: `repositories/` e `gateways/`. As duas "buscam dados fora do use case". Então por que separar?

## O conceito

### Repositório (*Repository Pattern*)

> Um repositório faz uma coleção de entidades **que são nossas** parecer uma lista em memória.

O use case pede `pokemonRepository.findByTrainerId(1)` como se pedisse para filtrar um array. Ele não sabe se por trás existe SQL, Prisma, um arquivo JSON ou um array de verdade.

Características:
- Os dados **pertencem ao nosso sistema**: fomos nós que salvamos e podemos ler, criar, alterar e apagar.
- Trabalha com **entidades do domínio** (`Pokemon`, `Trainer`), nunca com o formato do banco (linhas, colunas `snake_case`).
- Normalmente tem operações de CRUD: `create`, `findById`, `update`, `delete`...

### Gateway

> Um gateway é a **porta de entrada para um sistema externo** que não controlamos.

Características:
- Os dados **pertencem a outro sistema** (a PokéAPI). Só podemos **consultar**; não criamos nem apagamos Pokémons na PokéAPI.
- O sistema externo pode estar **fora do ar, lento ou mudar de formato** sem nos avisar.
- Precisa **traduzir** o formato de lá para o nosso (veja *camada anti-corrupção*, abaixo).

### Resumo

| | Repositório | Gateway |
|---|---|---|
| Dono dos dados | Nós | Terceiros |
| Operações | Ler e escrever | Geralmente só ler |
| Falhas típicas | Violação de constraint, registro inexistente | Timeout, 5xx, rede, mudança de contrato |
| Exemplo no projeto | `IPokemonRepository`, `IPgTrainerRepository` | `IPokeApiGateway` |

---

## Por que usei aqui

O projeto tem **duas fontes de dados de natureza bem diferente**:

1. **O banco PostgreSQL**, com os treinadores e os Pokémons *capturados*. É nosso.
2. **A PokéAPI**, com *todos* os Pokémons do universo e seus tipos, stats e imagens. É de terceiros.

Separar os dois conceitos deixa claro, só pelo nome, que tipo de cuidado cada um exige. Quando vejo `pokeApiGateway.findByName(...)`, já penso: *"isso pode demorar ou falhar com 503"*. Quando vejo `pokemonRepository.findById(...)`, penso: *"isso é rápido e é meu"*.

---

## Como está no código

### Os contratos (domínio)

```ts
// domain/repositories/IPokemonRepository.ts
export interface IPokemonRepository {
  createIfTeamHasRoom(pokemon: Pokemon, maxTeamSize: number): Promise<boolean>;
  findById(id: string): Promise<Pokemon | null>;
  findByTrainerId(trainerId: number): Promise<Pokemon[]>;
  countByTrainerId(trainerId: number): Promise<number>;
  delete(id: string): Promise<void>;
}

// domain/gateways/IPokeApiGateway.ts
export interface IPokeApiGateway {
  findByName(name: string): Promise<ExternalPokemonDetails | null>;
}
```

Os métodos refletem **o que o negócio precisa**, não "tudo que o banco sabe fazer". Não existe um `findAll()` de Pokémons, porque nenhum caso de uso precisa listar todas as capturas do sistema. Isso se chama **interface enxuta** (o "I" do SOLID: *Interface Segregation*).

O retorno `| null` é uma convenção do projeto: **"não encontrei" não é erro técnico**, é um resultado normal. Quem decide se isso vira 404 é o use case.

### As implementações (infraestrutura)

| Interface | Implementação real | Implementação de teste/mock |
|---|---|---|
| `IPokemonRepository` | [PrismaPokemonRepository](../src/infrastructure/database/prisma/prismaPokemon.repository.ts) | [InMemoryPokemonRepository](../src/infrastructure/database/in-memory/InMemoryPokemonRepository.ts) |
| `IPgTrainerRepository` | [PrismaTrainerRepository](../src/infrastructure/database/prisma/prismaTrainers.repository.ts) | [InMemoryTrainerRepository](../src/infrastructure/database/in-memory/InMemoryTrainerRepository.ts) |
| `IPokeApiGateway` | [PokeApiAxiosGateway](../src/infrastructure/providers/poke-api-axios-gateway.ts) | [InMemoryPokemonGateway](../src/infrastructure/providers/in-memory-pokemon-gateway.ts) |

Cada interface tem **duas implementações**, e isso é a prova de que a abstração funciona.

### Mapeamento: o repositório traduz banco ↔ entidade

O Prisma devolve um objeto "plano" com uma coluna por stat (`hp`, `attack`, ...). A entidade `Pokemon` agrupa os stats num objeto `stats`. Quem faz a ponte são dois métodos privados:

```ts
private toEntity(row: PrismaPokemon): Pokemon  // banco → domínio
private toData(pokemon: Pokemon)               // domínio → banco
```

Assim, se eu reorganizar as colunas no banco, só o repositório muda. O resto do sistema continua vendo `pokemon.stats.hp`.

### Camada anti-corrupção no gateway

A PokéAPI devolve um JSON enorme e com um formato estranho para o nosso uso:

```json
{
  "id": 25,
  "base_experience": 112,
  "types": [{ "slot": 1, "type": { "name": "electric" } }],
  "stats": [{ "base_stat": 35, "stat": { "name": "hp" } }, ...],
  "sprites": { "other": { "official-artwork": { "front_default": "https://..." } } }
}
```

Se esse formato "vazasse" para o domínio, o use case teria `data.stats.find(s => s.stat.name === 'special-attack').base_stat` espalhado por todo lado. E se a PokéAPI mudasse o JSON, quebraria tudo.

Por isso o gateway tem uma **camada anti-corrupção** (*Anti-Corruption Layer*, termo do DDD):

- a interface `PokeApiPokemonResponse` (o formato *deles*) é declarada **só dentro do arquivo do gateway**, sem `export`;
- o método `toDetails` converte para `ExternalPokemonDetails` (o formato *nosso*, definido no domínio):

```ts
types: [...data.types].sort((a, b) => a.slot - b.slot).map((t) => t.type.name),
// [{slot:1, type:{name:'electric'}}]  →  ['electric']

stats: { specialAttack: stat('special-attack'), ... }
// lista de objetos  →  objeto com camelCase
```

O nome vem do fato de o modelo externo "corromper" o nosso se deixarmos ele entrar. A camada fica na fronteira e traduz.

Detalhes do gateway (timeout, erros, mock) estão em [Integração com a PokéAPI](Integracao-com-a-PokeAPI.md).

---

## Pontos de atenção

- **O repositório em memória precisa se comportar como o real.** Se o `InMemoryTrainerRepository` não simulasse o `autoincrement` (o `nextId++`), os testes passariam com `id: undefined` e esconderiam bugs. Um fake ruim dá falsa confiança.
- **O mock do gateway devolve cópias.** O `InMemoryPokemonGateway` faz `{ ...pokemon, types: [...pokemon.types] }`. Sem isso, um teste que alterasse o array `types` estragaria a "base de dados" fixa para os próximos testes.
- **`IPgTrainerRepository`**: o "Pg" no nome é resquício da implementação antiga com `pg`. Pela própria lógica desta página, o nome de uma interface do domínio não deveria citar tecnologia.

---

## 🧠 Perguntas para me testar

<details>
<summary>Qual a diferença essencial entre repositório e gateway?</summary>

O repositório acessa dados **nossos** (lemos e escrevemos). O gateway acessa um **sistema externo** que não controlamos e que pode falhar ou mudar.
</details>

<details>
<summary>O que é uma camada anti-corrupção e onde ela está no projeto?</summary>

Uma camada que traduz o modelo de um sistema externo para o nosso, impedindo que o formato de lá se espalhe pelo código. Está no `toDetails` do `PokeApiAxiosGateway`, junto com a interface privada `PokeApiPokemonResponse`.
</details>

<details>
<summary>Por que <code>findById</code> retorna <code>null</code> em vez de lançar erro?</summary>

Porque "não encontrado" é um resultado esperado, não uma falha técnica. Quem decide o que isso significa (404, criar um novo, ignorar) é o use case.
</details>
