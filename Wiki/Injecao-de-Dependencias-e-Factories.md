# 🧩 Injeção de Dependências e Factories

## O conceito

### Dependência

Uma classe **depende** de outra quando precisa dela para funcionar. O `CapturePokemonUseCase` depende de um repositório de Pokémons, de um repositório de treinadores e de um gateway da PokéAPI.

### O jeito "acoplado" (sem injeção)

```ts
class CapturePokemonUseCase {
  private pokemonRepository = new PrismaPokemonRepository(); // ❌ a classe escolhe sozinha
  // ...
}
```

Problemas:
- O use case agora **conhece o Prisma**, o que quebra a [Clean Architecture](Clean-Architecture.md).
- Para testar, preciso de um banco de verdade. Não consigo trocar por um repositório em memória.

### Injeção de Dependência (DI)

> A classe **não cria** suas dependências. Ela as **recebe de fora**, geralmente pelo construtor.

```ts
class CapturePokemonUseCase {
  constructor(
    private readonly pokemonRepository: IPokemonRepository, // ✅ recebe pronto
    // ...
  ) {}
}
```

O use case diz *"preciso de algo que cumpra `IPokemonRepository`"*. **Quem** vai entregar esse algo é problema de outra parte do código: a factory.

> 💡 O `private readonly` no parâmetro do construtor é um atalho do TypeScript (*parameter properties*): declara o atributo, atribui o valor e impede reatribuição, tudo numa linha.

### Factory

Uma **factory** é uma função cujo trabalho é **construir um objeto já com todas as dependências montadas**. No projeto, ela fica em `src/main/factories/`.

---

## Por que usei aqui

Para atender a rota de captura, preciso montar esta árvore:

```
CaptureController
├── CapturePokemonUseCase
│   ├── PrismaPokemonRepository
│   ├── PrismaTrainerRepository
│   └── PokeApiAxiosGateway (ou InMemoryPokemonGateway)
├── GetTrainerTeamUseCase
│   ├── PrismaPokemonRepository
│   └── PrismaTrainerRepository
└── ReleasePokemonUseCase
    ├── PrismaPokemonRepository
    └── PrismaTrainerRepository
```

Sem factory, essa montagem ficaria no arquivo de rotas, misturada com a definição das URLs. Com a factory:

1. **Existe um único lugar que conhece as classes concretas.** Quero trocar Prisma por outra coisa? Mudo uma linha na factory. As rotas, os controllers e os use cases nem ficam sabendo.
2. **As rotas ficam limpas:** `const captureController = makeCaptureController();` e pronto.
3. **A decisão "PokéAPI real ou mock?" fica centralizada** em [makePokeApiGateway.factory.ts](../src/main/factories/makePokeApiGateway.factory.ts).

Isso aconteceu de verdade no projeto: a troca de `InMemoryPokemonRepository` → `PgPokemonRepository` → `PrismaPokemonRepository` foi, nas três vezes, uma mudança **só na factory**.

---

## Como está no código

### A factory do controller de captura

[makeCaptureController.factory.ts](../src/main/factories/makeCaptureController.factory.ts):

```ts
// Criados UMA vez, quando o módulo é carregado
const pokemonRepository = new PrismaPokemonRepository();
const trainerRepository = new PrismaTrainerRepository();
const pokeApiGateway = makePokeApiGateway();

export function makeCaptureController(): CaptureController {
  return new CaptureController(
    new CapturePokemonUseCase(pokemonRepository, trainerRepository, pokeApiGateway),
    new GetTrainerTeamUseCase(pokemonRepository, trainerRepository),
    new ReleasePokemonUseCase(pokemonRepository, trainerRepository),
  );
}
```

Repare que os repositórios ficam **fora** da função, no nível do módulo:

- Na época do repositório **em memória**, isso era *obrigatório*: se cada chamada criasse um repositório novo, cada um teria seu próprio array vazio e os dados "sumiriam".
- Com o **Prisma**, os dados estão no banco, então não faria diferença para os dados. Mas continua sendo bom: evita criar objetos à toa, e todos usam o mesmo `PrismaClient` (que gerencia um pool de conexões).

### A factory que escolhe a implementação

```ts
export function makePokeApiGateway(): IPokeApiGateway {
  if (process.env.USE_EXTERNAL_API === 'false') {
    return new InMemoryPokemonGateway();
  }
  return new PokeApiAxiosGateway();
}
```

O tipo de retorno é a **interface** `IPokeApiGateway`. Quem chama não sabe (nem precisa saber) qual das duas veio. Isso é **polimorfismo** em ação: duas classes diferentes, o mesmo contrato.

### Onde a factory é chamada

Nas rotas, uma vez só, quando o arquivo é carregado:

```ts
// trainers.routes.ts
const trainerController = makeTrainerController();
const captureController = makeCaptureController();

router.post('/:trainerId/captures', validateRequest(...), (req, res) => captureController.capture(req, res));
```

> ⚠️ **Por que `(req, res) => captureController.capture(req, res)` e não só `captureController.capture`?**
> Se eu passar o método solto, o Express o chama sem o objeto, e o `this` dentro dele fica `undefined`. Aí `this.capturePokemonUseCase` quebra. A arrow function preserva o `this`. Alternativa: `captureController.capture.bind(captureController)`.

### E os testes?

Nos testes, **eu sou a factory**. Monto o use case à mão com as versões em memória:

```ts
sut = new CapturePokemonUseCase(
  new InMemoryPokemonRepository(),
  new InMemoryTrainerRepository(),
  new InMemoryPokemonGateway(),
);
```

Esse é o maior benefício da DI: **o mesmo use case roda com o banco real em produção e com arrays nos testes**, sem mudar uma linha dele.

---

## DI manual vs. container de DI

O que fiz aqui é **DI manual** (*poor man's DI*): as factories são funções comuns que dão `new` nas coisas.

Projetos maiores costumam usar um **container de DI** (`tsyringe`, `inversify`, ou o sistema do NestJS), em que eu registro "quando pedirem `IPokemonRepository`, entregue `PrismaPokemonRepository`" e o container monta tudo sozinho, geralmente com decorators (`@injectable()`).

| | DI manual (factories) | Container de DI |
|---|---|---|
| Curva de aprendizado | Nenhuma: é só `new` | Precisa aprender a ferramenta |
| Visibilidade | Vejo exatamente o que é criado | Parece mágica |
| Escala | Fica verboso com centenas de classes | Escala bem |
| Indicado para | Projetos pequenos e médios, aprendizado | Projetos grandes |

Para o PokéManager, DI manual é a escolha certa: são 3 controllers e 8 use cases.

---

## Pontos de atenção

- **A factory é o único lugar que pode importar de todas as camadas.** Se eu vir um `new PrismaPokemonRepository()` dentro de um use case ou controller, é um erro de arquitetura.
- **A ordem dos argumentos importa.** Se eu adicionar uma dependência num use case, preciso atualizar a factory e os testes. O TypeScript avisa se eu esquecer.
- Uma melhoria possível: a factory poderia receber o repositório como parâmetro opcional, por exemplo `makeCaptureController(repo = new PrismaPokemonRepository())`, o que facilitaria testes de integração do controller.

---

## 🧠 Perguntas para me testar

<details>
<summary>O que é injeção de dependência, em uma frase?</summary>

A classe recebe de fora (pelo construtor) os objetos de que precisa, em vez de criá-los ela mesma.
</details>

<details>
<summary>Por que os repositórios são criados fora da função <code>makeCaptureController</code>?</summary>

Para existir uma única instância compartilhada. Com o repositório em memória, isso era necessário para os dados persistirem entre requisições. Com o Prisma, evita instâncias desnecessárias.
</details>

<details>
<summary>Por que a rota usa uma arrow function em vez de passar <code>controller.capture</code> direto?</summary>

Para preservar o `this`. Passando o método solto, o Express o chama sem o objeto e `this` fica `undefined`.
</details>

<details>
<summary>Qual o tipo de retorno de <code>makePokeApiGateway</code> e por que isso importa?</summary>

`IPokeApiGateway`, a interface. Quem consome não fica acoplado a nenhuma implementação específica.
</details>
