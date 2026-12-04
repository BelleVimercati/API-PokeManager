# 🔗 Integração com a PokéAPI

## O conceito

A [PokéAPI](https://pokeapi.co/docs/v2) é uma API REST pública e gratuita com os dados de todos os Pokémons. O PokéManager a usa como **fonte da verdade** sobre as espécies: tipos, stats, imagens.

Integrar com um serviço externo traz problemas que **não existem** quando falo só com meu banco:

| Problema | Pergunta que preciso responder |
|---|---|
| **Indisponibilidade** | E se a PokéAPI cair? |
| **Lentidão** | E se ela demorar 30 segundos para responder? |
| **Formato diferente** | O JSON dela não é o formato que eu quero usar |
| **Mudança de contrato** | E se eles mudarem o JSON amanhã? |
| **Dependência para desenvolver** | E se eu estiver sem internet? E nos testes? |

Cada um desses problemas tem uma solução no código.

---

## Onde fica

| Arquivo | Papel |
|---|---|
| [IPokeApiGateway.ts](../src/domain/gateways/IPokeApiGateway.ts) | **Contrato** (domínio): `findByName(name) → ExternalPokemonDetails \| null` |
| [poke-api-axios-gateway.ts](../src/infrastructure/providers/poke-api-axios-gateway.ts) | Implementação **real**, com Axios |
| [in-memory-pokemon-gateway.ts](../src/infrastructure/providers/in-memory-pokemon-gateway.ts) | Implementação **falsa** (3 Pokémons fixos) |
| [makePokeApiGateway.factory.ts](../src/main/factories/makePokeApiGateway.factory.ts) | Escolhe qual usar, pela variável `USE_EXTERNAL_API` |

Conceito de gateway em [Gateways e Repositórios](Gateways-e-Repositorios.md).

---

## Problema 1: lentidão → **timeout**

```ts
const POKEAPI_TIMEOUT_MS = 3000;

private readonly http = axios.create({
  baseURL: 'https://pokeapi.co/api/v2',
  timeout: POKEAPI_TIMEOUT_MS,
});
```

**Por que isso é tão importante?** Sem timeout, se a PokéAPI travar, a requisição do meu usuário fica **pendurada indefinidamente**. Pior: cada requisição pendurada ocupa recursos do servidor (memória, sockets). Com tráfego, o servidor inteiro pode ficar sem recursos por causa de **um** serviço externo lento. Isso se chama **falha em cascata**.

Com timeout de 3s, na pior das hipóteses o usuário espera 3s e recebe um 503 claro.

> 💡 **Por que 3 segundos?** A PokéAPI responde normalmente em bem menos de 1s. Três segundos dão folga para uma oscilação sem deixar o usuário esperando demais. É um número de bom senso, não uma regra.

### `axios.create` em vez de `axios.get` direto

Criar uma **instância** configurada (`baseURL` + `timeout`) garante que **toda** chamada desse gateway herda as configurações. Não tem como esquecer o timeout numa chamada nova.

---

## Problema 2: indisponibilidade → **tratamento de erros**

### Tratamento de erros: o que vira o quê

```ts
async findByName(name: string): Promise<ExternalPokemonDetails | null> {
  try {
    const slug = encodeURIComponent(name.trim().toLowerCase());
    const { data } = await this.http.get<PokeApiPokemonResponse>(`/pokemon/${slug}`);
    return this.toDetails(data);
  } catch (error) {
    if (!axios.isAxiosError(error)) throw error;               // (a)
    if (error.response?.status === 404) return null;            // (b)
    if (error.code && UNAVAILABLE_ERROR_CODES.has(error.code)) {
      console.warn(`[PokeAPI] falha de infraestrutura: ${error.code}`);
    }
    throw new ServiceUnavailableError(POKEAPI_UNAVAILABLE_MESSAGE); // (c)
  }
}
```

| Situação | O que acontece | Resposta final |
|---|---|---|
| (a) Erro que **não** veio do Axios (ex.: bug no `toDetails`) | Relança como está | `500`: é bug nosso e precisa aparecer |
| (b) PokéAPI respondeu **404** | Retorna `null` | O use case transforma em `404 Pokémon não encontrado` |
| (c) Timeout, rede, DNS, 5xx... | `ServiceUnavailableError` | `503` com mensagem amigável |

Decisões importantes aqui:

- **404 da PokéAPI não é erro técnico.** "Esse Pokémon não existe" é uma resposta **válida**. Por isso vira `null` (resultado normal) e não exceção. Quem decide que isso é um 404 para o *meu* cliente é o use case.
- **Não repasso o erro do Axios para fora.** Ele contém a URL, os headers e detalhes internos. O cliente só precisa saber "o serviço externo está indisponível, tente mais tarde".
- **O `console.warn` com o código** fica para mim, no log, para eu entender o que houve.

Os códigos em `UNAVAILABLE_ERROR_CODES`:

| Código | Significado |
|---|---|
| `ECONNABORTED` / `ETIMEDOUT` | Passou do timeout |
| `ERR_NETWORK` | Falha de rede genérica |
| `ENOTFOUND` | DNS não resolveu `pokeapi.co` (sem internet) |
| `ECONNREFUSED` | O servidor recusou a conexão |
| `ERR_BAD_RESPONSE` | A PokéAPI respondeu 5xx |

### Por que 503 e não 500 ou 502?

- `500` = "o erro é **nosso**". Não é o caso.
- `502 Bad Gateway` = "o servidor de cima respondeu algo inválido". Seria aceitável para um 5xx da PokéAPI.
- `503 Service Unavailable` = "indisponível **temporariamente**, tente depois". Comunica melhor a ação esperada do cliente. Optei por usar um só status para todas as falhas de infraestrutura, para simplificar.

---

## Problema 3: formato diferente → **camada anti-corrupção**

O JSON da PokéAPI para um Pokémon tem **centenas** de campos. Uso só uns 10, e num formato bem diferente:

```ts
// Formato DELES: declarado só neste arquivo, sem export
interface PokeApiPokemonResponse {
  id: number;
  base_experience: number | null;
  types: { slot: number; type: { name: string } }[];
  stats: { base_stat: number; stat: { name: string } }[];
  sprites: { other?: { 'official-artwork'?: { front_default: string | null } } };
  ...
}
```

O `toDetails` traduz para o formato **nosso** (`ExternalPokemonDetails`, definido no domínio):

```ts
private toDetails(data: PokeApiPokemonResponse): ExternalPokemonDetails {
  const stat = (name: string): number =>
    data.stats.find((s) => s.stat.name === name)?.base_stat ?? 0;

  return {
    id: data.id,
    name: data.name,
    types: [...data.types].sort((a, b) => a.slot - b.slot).map((t) => t.type.name),
    spriteUrl: data.sprites.other?.['official-artwork']?.front_default ?? null,
    baseExperience: data.base_experience,
    height: data.height,
    weight: data.weight,
    stats: {
      hp: stat('hp'),
      attack: stat('attack'),
      specialAttack: stat('special-attack'),   // kebab-case → camelCase
      ...
    },
  };
}
```

Detalhes que mostram cuidado:

- **`.sort` pelo `slot`**: o tipo **primário** do Pokémon é o `slot: 1`. Ordenando, garanto `['grass', 'poison']` e não `['poison', 'grass']`. O `[...data.types]` cria uma cópia antes de ordenar, porque `.sort()` **modifica** o array original.
- **Optional chaining (`?.`) + nullish coalescing (`??`)** nos sprites: nem todo Pokémon tem arte oficial. Sem o `?.`, um Pokémon sem `other` causaria `Cannot read properties of undefined`, um 500. Com ele, a imagem fica `null`.
- **`stat(...) ?? 0`**: se um stat não vier, assume 0 em vez de quebrar.
- **A interface interna não tem `export`**: é impossível usar o formato da PokéAPI fora deste arquivo. A "corrupção" fica contida.

Se a PokéAPI mudar o JSON amanhã, **só o `toDetails` muda**. Use cases, controllers e banco nem ficam sabendo.

### `encodeURIComponent` no nome

```ts
const slug = encodeURIComponent(name.trim().toLowerCase());
```

O nome vai **dentro da URL** (`/pokemon/pikachu`). Se alguém mandar `"pika/../../algo"` ou `"mr mime"`, o `encodeURIComponent` escapa os caracteres especiais (`/` → `%2F`, espaço → `%20`). Isso impede que o usuário manipule o caminho da URL para a PokéAPI.

> O `trim().toLowerCase()` também já foi feito pelo Zod. Repetir aqui torna o gateway **seguro por conta própria**, sem depender de quem o chama. É a mesma ideia de defesa em profundidade.

---

## Problema 4: depender de internet → **mock**

O [InMemoryPokemonGateway](../src/infrastructure/providers/in-memory-pokemon-gateway.ts) implementa a **mesma interface** com 3 Pokémons fixos (pikachu, charmander, bulbasaur), **no mesmo formato** que o gateway real devolve.

Ativado com `USE_EXTERNAL_API=false` no `.env`. Serve para:
- **Testes unitários**: rápidos, sem rede, determinísticos (o resultado nunca muda).
- **Desenvolver offline** ou quando a PokéAPI está fora.
- **Apresentações**: sem risco da internet do auditório falhar na hora. 😅

```ts
// Devolve uma cópia para ninguém alterar a lista estática
return { ...pokemon, types: [...pokemon.types], stats: { ...pokemon.stats } };
```

Sem a cópia, se um código alterasse `details.types.push('fire')`, o Pikachu "da base" ganharia um tipo para sempre e os testes seguintes falhariam de forma misteriosa.

---

## Pokédex vs. captura: dois usos do mesmo gateway

| | `GET /pokedex/search` | `POST /trainers/:id/captures` |
|---|---|---|
| Use case | `SearchPokedexUseCase` | `CapturePokemonUseCase` |
| Grava no banco? | ❌ | ✅ |
| Devolve | Todos os dados (inclui altura, peso, XP base) | Só o que é salvo na captura |

`baseExperience`, `height` e `weight` aparecem na busca mas **não** são salvos na captura. São características da espécie, consultáveis a qualquer momento na Pokédex, enquanto a captura guarda o que importa para o time (tipos, stats, imagem).

---

## O que poderia melhorar

- **Cache.** O Pikachu de hoje é igual ao de amanhã. Um cache em memória (ou Redis) com validade de algumas horas evitaria chamadas repetidas e protegeria contra quedas da PokéAPI.
- **Retry com backoff.** Uma falha de rede momentânea poderia ser tentada de novo 1 ou 2 vezes, com espera crescente, antes de devolver 503.
- **Circuit breaker.** Se a PokéAPI falhar muitas vezes seguidas, parar de chamá-la por um tempo e responder 503 na hora, sem esperar o timeout em cada requisição.
- **Testar o próprio gateway.** Hoje os testes usam o mock. Um teste do `PokeApiAxiosGateway` com a rede simulada (`msw` ou `nock`) verificaria o `toDetails` e o tratamento de erros.

---

## 🧠 Perguntas para me testar

<details>
<summary>O que acontece sem timeout se a PokéAPI travar?</summary>

As requisições ficam penduradas indefinidamente, acumulando recursos no servidor, o que pode derrubá-lo (falha em cascata).
</details>

<details>
<summary>Por que o 404 da PokéAPI vira <code>null</code> e não uma exceção?</summary>

Porque "não existe" é uma resposta válida, não uma falha técnica. O use case decide o que isso significa.
</details>

<details>
<summary>Por que um erro que não é do Axios é relançado sem tratamento?</summary>

Porque é um bug nosso (ex.: no `toDetails`). Precisa virar 500 e aparecer no log, em vez de ser mascarado como "PokéAPI indisponível".
</details>

<details>
<summary>Por que ordenar os tipos pelo <code>slot</code>?</summary>

O slot 1 é o tipo primário. Ordenar garante uma ordem consistente e significativa.
</details>

<details>
<summary>Para que serve o <code>encodeURIComponent</code>?</summary>

Para escapar caracteres especiais do nome que vai na URL, impedindo que o usuário manipule o caminho da requisição.
</details>
