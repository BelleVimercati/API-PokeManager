# 🧪 Testes

## O conceito

### Por que testar automaticamente?

Testar no Postman funciona para ver se algo funciona **agora**. Mas:
- toda mudança exigiria refazer todos os cliques;
- alguns cenários são **impossíveis** de reproduzir na mão, como 10 capturas no mesmo milissegundo;
- não dá para garantir que uma mudança nova não quebrou uma regra antiga (**regressão**).

Um teste automatizado é **código que verifica código**. Roda em segundos, sempre igual, quantas vezes eu quiser.

### A pirâmide de testes

```
        ╱╲         E2E: a API inteira, de ponta a ponta (lento, frágil, poucos)
       ╱  ╲
      ╱────╲       Integração: várias peças juntas, com banco real
     ╱      ╲
    ╱────────╲     Unitários: uma peça isolada (rápido, muitos)  ← o projeto está aqui
```

O projeto tem **testes unitários dos use cases**, porque é ali que estão as **regras de negócio**, a parte que mais importa garantir.

---

## Por que testes unitários dos use cases (e por que são tão fáceis aqui)

Lembra da [Injeção de Dependência](Injecao-de-Dependencias-e-Factories.md)? O use case recebe as dependências pelo construtor, como **interfaces**. Nos testes, entrego versões em memória:

```ts
sut = new CapturePokemonUseCase(
  new InMemoryPokemonRepository(),   // no lugar do Prisma
  new InMemoryTrainerRepository(),   // no lugar do Prisma
  new InMemoryPokemonGateway(),      // no lugar da PokéAPI
);
```

Resultado:
- ⚡ **Rápidos**: sem banco e sem rede, a suíte inteira roda em milissegundos;
- 🎯 **Determinísticos**: o resultado nunca depende de a PokéAPI estar no ar;
- 🔒 **Isolados**: cada teste começa do zero.

> 💡 Essa é a **recompensa** da Clean Architecture. Se o use case desse `new PrismaPokemonRepository()` sozinho, seria impossível testá-lo sem um banco.

---

## Ferramentas

- **[Vitest](https://vitest.dev/)**: framework de testes. API parecida com o Jest, mas mais rápido e com suporte nativo a TypeScript.
- **`@vitest/coverage-v8`**: mede a cobertura.

| Comando | O que faz |
|---|---|
| `npm test` | Roda tudo uma vez |
| `npm run test:watch` | Fica observando e roda de novo a cada mudança |
| `npm run test:coverage` | Roda e gera relatório em `coverage/index.html` |
| `npm run typecheck` | Checa os tipos de `src` + `tests` ⚠️ o Vitest **não** checa tipos |

### Configuração ([vitest.config.ts](../vitest.config.ts))

```ts
resolve: { alias: { '@domain': src('domain'), ... } },   // mesmos aliases do tsconfig
test: {
  include: ['tests/**/*.spec.ts'],
  coverage: { include: ['src/application/**', 'src/domain/**'] },
}
```

- **Aliases duplicados:** o Vitest não lê o `paths` do `tsconfig.json`, então precisei repetir.
- **A cobertura mede só `application` e `domain`:** são as camadas que os testes unitários exercitam. Medir controllers e o Prisma daria um número artificialmente baixo e nada informativo.

---

## Anatomia de um teste

```ts
describe('CapturePokemonUseCase', () => {          // agrupa os testes de uma unidade
  let pokemonRepository: InMemoryPokemonRepository;
  let sut: CapturePokemonUseCase;

  beforeEach(() => {                                 // roda ANTES de cada `it`
    pokemonRepository = new InMemoryPokemonRepository();
    // ...
    sut = new CapturePokemonUseCase(...);
  });

  it('captura o Pokémon com os dados da PokéAPI e associa ao treinador', async () => {
    // Arrange (preparar)
    const trainer = await createTrainer(trainerRepository);

    // Act (agir)
    const pokemon = await sut.execute({ trainerId: trainer.id!, pokemonName: 'bulbasaur' });

    // Assert (verificar)
    expect(pokemon.trainerId).toBe(trainer.id);
    expect(pokemon.types).toEqual(['grass', 'poison']);
    expect(pokemonRepository.items).toHaveLength(1);
  });
});
```

### Conceitos

- **`sut`** = *System Under Test*. Convenção para deixar claro **quem** está sendo testado; o resto são coadjuvantes.
- **`beforeEach`** recria tudo antes de cada teste. Sem isso, um Pokémon capturado num teste "vazaria" para o próximo, e os testes passariam ou falhariam dependendo da **ordem**, um pesadelo para depurar.
- **AAA (Arrange-Act-Assert)**: prepara o cenário, executa **uma** ação e verifica o resultado. Facilita ler qualquer teste.
- **Nomes descritivos em português**: o nome do `it` diz a **regra** testada. Quando falha, a mensagem já explica o que quebrou.
- **`toBe` vs `toEqual`**: `toBe` compara identidade (`===`), bom para primitivos. `toEqual` compara **conteúdo**, necessário para arrays e objetos (`['grass'] === ['grass']` é `false`!).

### Testando erros

```ts
await expect(sut.execute({ trainerId: 999, pokemonName: 'pikachu' }))
  .rejects.toBeInstanceOf(NotFoundError);
```

- `.rejects` espera que a Promise seja **rejeitada**.
- `toBeInstanceOf(NotFoundError)` verifica o **tipo** do erro, que é bem mais robusto que comparar a mensagem.
- `toMatchObject({ statusCode: 409 })` verifica propriedades específicas.

> ⚠️ O `await` antes do `expect` é obrigatório. Sem ele, o teste termina antes de a Promise resolver e **passa sempre**, mesmo se o código estiver errado.

---

## Test doubles: fakes, spies e stubs

"Test double" (dublê de teste) é qualquer coisa que substitui uma dependência real. O projeto usa três tipos:

### Fake: implementação de verdade, só que simples

Os repositórios `InMemory*` e o `InMemoryPokemonGateway` **funcionam de verdade**: salvam num array, buscam, contam. Só não usam banco.

```ts
// InMemoryTrainerRepository simula até o autoincrement
async create(trainer) {
  const created = new Trainer({ id: this.nextId++, ... });
  ...
}
```

**Por que fakes em vez de mocks para tudo?** Com um fake, o teste verifica o **comportamento** ("depois de capturar, o time tem 1 Pokémon"), não a **implementação** ("chamou `create` com tais argumentos"). Se eu refatorar o use case por dentro, os testes continuam passando, desde que o comportamento seja o mesmo.

### Spy: observar as chamadas

```ts
it('lança NotFoundError se o treinador não existe, sem consultar a PokéAPI', async () => {
  const findByName = vi.spyOn(gateway, 'findByName');   // começa a "espionar"

  await expect(sut.execute({ trainerId: 999, ... })).rejects.toBeInstanceOf(NotFoundError);
  expect(findByName).not.toHaveBeenCalled();           // a PokéAPI NÃO foi chamada
});
```

O `vi.spyOn` deixa o método funcionando normalmente, mas **registra** cada chamada. Serve para testar a **otimização** de não chamar a PokéAPI à toa: o resultado (404) seria o mesmo de qualquer jeito, mas quero garantir que a chamada cara não acontece.

### Stub: forçar uma resposta

```ts
it('lança ConflictError se a última vaga for ocupada entre a checagem e o salvamento', async () => {
  vi.spyOn(pokemonRepository, 'createIfTeamHasRoom').mockResolvedValue(false);
  // ...
});
```

O `mockResolvedValue(false)` **substitui** o método: ele passa a retornar `false` sem fazer nada. É o jeito de simular um cenário raro e difícil de produzir naturalmente ("a vaga sumiu entre o passo 2 e o passo 4") sem depender de timing.

| | O método roda de verdade? | Para quê |
|---|---|---|
| **Fake** | Sim (versão simples) | Comportamento realista sem infraestrutura |
| **Spy** | Sim | Verificar **se/como** foi chamado |
| **Stub** | Não (resposta fixa) | Forçar um cenário específico |

---

## Helpers: evitando repetição

[tests/unit/helpers.ts](../tests/unit/helpers.ts):

```ts
createTrainer(repository, name = 'Ash Ketchum')   // cria e salva um treinador
makePokemon(trainerId, name = 'pikachu')          // monta um Pokemon válido (sem salvar)
```

Todos os testes precisam de "um treinador qualquer" ou "um Pokémon qualquer". Sem helpers, cada teste teria 15 linhas montando um `Pokemon` com todos os stats, escondendo o que realmente importa no teste.

> Repare na diferença de nome: `create...` **salva** (é async, mexe no repositório) e `make...` só **constrói** o objeto. É uma convenção útil.

---

## O que está coberto

| Arquivo | Cenários |
|---|---|
| [CapturePokemonUseCase.spec.ts](../tests/unit/CapturePokemonUseCase.spec.ts) | Captura com sucesso (dados da PokéAPI corretos) · mesmo Pokémon várias vezes · treinador inexistente **sem chamar a PokéAPI** · Pokémon inexistente não salva nada · time cheio **sem chamar a PokéAPI** · limite é por treinador · vaga ocupada entre checagem e salvamento · **10 capturas simultâneas → só 6 entram** |
| [GetTrainerTeamUseCase.spec.ts](../tests/unit/GetTrainerTeamUseCase.spec.ts) | Retorna só os do treinador · lista vazia · treinador inexistente |
| [ReleasePokemonUseCase.spec.ts](../tests/unit/ReleasePokemonUseCase.spec.ts) | Remove · libera vaga · treinador inexistente · Pokémon inexistente · **não solta Pokémon de outro treinador** |
| [SearchPokedexUseCase.spec.ts](../tests/unit/SearchPokedexUseCase.spec.ts) | Retorna dados · Pokémon inexistente |

O teste de concorrência está explicado em [Concorrência na Captura](Concorrencia-na-Captura.md#como-foi-testado).

---

## O que **não** está coberto (e como seria)

| Lacuna | Como testar |
|---|---|
| Use cases de **Treinador** (Create, Update...) | Mesma receita: `InMemoryTrainerRepository` + `sut` |
| **Schemas Zod** | Testes diretos: `expect(() => schema.parse({ name: 'ab' })).toThrow()` |
| **Repositórios Prisma** (inclusive o lock de verdade) | Testes de **integração** com um Postgres de teste (Docker ou Testcontainers) |
| **Gateway Axios** (`toDetails`, timeout, 503) | Simular a rede com `msw` ou `nock` |
| **Rotas completas** (status, JSON, middlewares) | `supertest` chamando o `app` do Express (para isso, o `server.ts` precisaria exportar o `app` separado do `listen`) |

---

## Como escrever um teste novo (receita)

1. Criar `tests/unit/NomeDoUseCase.spec.ts`.
2. No `beforeEach`, instanciar repositórios em memória e o `sut`.
3. Para cada regra, um `it('descreve a regra', ...)` com Arrange-Act-Assert.
4. Testar o caminho feliz **e** cada erro possível do use case.
5. Rodar `npm test` **e** `npm run typecheck`.

Exemplo para o `CreateTrainerUseCase`:

```ts
describe('CreateTrainerUseCase', () => {
  let repository: InMemoryTrainerRepository;
  let sut: CreateTrainerUseCase;

  beforeEach(() => {
    repository = new InMemoryTrainerRepository();
    sut = new CreateTrainerUseCase(repository);
  });

  it('não permite e-mail duplicado', async () => {
    await sut.execute({ name: 'Ash', email: 'ash@pokemon.com' });

    await expect(
      sut.execute({ name: 'Outro Ash', email: 'ash@pokemon.com' }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
```

---

## 🧠 Perguntas para me testar

<details>
<summary>Por que os use cases são fáceis de testar neste projeto?</summary>

Porque recebem as dependências como interfaces pelo construtor. Nos testes, passo implementações em memória no lugar do Prisma e da PokéAPI.
</details>

<details>
<summary>Diferença entre fake, spy e stub?</summary>

Fake: implementação simples que funciona de verdade. Spy: observa as chamadas sem alterar o comportamento. Stub: substitui a resposta por uma fixa.
</details>

<details>
<summary>Por que o <code>beforeEach</code> recria os repositórios?</summary>

Para cada teste começar do zero e não depender da ordem nem de dados deixados por outro teste.
</details>

<details>
<summary>Por que <code>npm test</code> não basta, e preciso do <code>typecheck</code>?</summary>

O Vitest transpila sem checar tipos. Um teste pode passar com erro de tipo.
</details>

<details>
<summary>Por que <code>Promise.allSettled</code> e não <code>Promise.all</code> no teste de concorrência?</summary>

`Promise.all` rejeita no primeiro erro e não espera as outras. `allSettled` espera todas e informa o resultado de cada uma, o que me permite contar 6 sucessos e 4 falhas.
</details>
