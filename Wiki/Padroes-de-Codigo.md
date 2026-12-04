# 📐 Padrões de Código

## Por que padrões importam

Código é lido muito mais vezes do que é escrito, inclusive por mim mesma daqui a seis meses. Padrões automatizados resolvem duas coisas:

1. **Consistência**: todo arquivo tem a mesma cara, então não perco tempo me adaptando.
2. **Discussões inúteis**: "aspas simples ou duplas?" é decidido **uma vez**, num arquivo de configuração, e a ferramenta aplica.

O projeto separa duas ferramentas com papéis diferentes:

| Ferramenta | Pergunta que responde | Exemplo |
|---|---|---|
| **Prettier** | "O código está **bonito**?" (formatação) | Aspas, ponto e vírgula, indentação, quebra de linha |
| **ESLint** | "O código tem **problemas**?" (qualidade) | Variável não usada, `any` explícito, código inalcançável |

---

## Prettier

[.prettierrc](../.prettierrc):

```json
{
  "semi": true,            // sempre ponto e vírgula
  "singleQuote": true,     // 'texto' e não "texto"
  "tabWidth": 2,           // 2 espaços de indentação
  "trailingComma": "all",  // vírgula no último item de listas e objetos
  "endOfLine": "crlf"      // quebra de linha do Windows
}
```

### Por que `trailingComma: "all"`?

```ts
const x = {
  a: 1,
  b: 2,    // ← vírgula aqui
};
```

Quando eu adicionar `c: 3`, o diff do Git mostra **só uma linha nova**, em vez de "mudou a linha do `b` (para pôr a vírgula) + adicionou `c`". Diffs mais limpos, revisão mais fácil.

### ⚠️ `endOfLine: "crlf"`

O projeto é desenvolvido no Windows, que usa `CRLF` (`\r\n`). Se alguém editar no Linux/Mac (`LF`), o Prettier acusa erro em **todas** as linhas. Uma alternativa mais portátil seria `"auto"` ou um `.gitattributes` com `* text=auto eol=lf`. Fica como possível melhoria.

---

## ESLint

[.eslintrc.json](../.eslintrc.json):

```json
"extends": [
  "eslint:recommended",                    // regras básicas de JS
  "plugin:@typescript-eslint/recommended", // regras de TS (ex.: evitar `any`)
  "plugin:prettier/recommended"            // roda o Prettier como regra do ESLint
],
"rules": {
  "prettier/prettier": "error",
  "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }]
}
```

- **`plugin:prettier/recommended`** faz duas coisas: desliga as regras de formatação do ESLint que brigariam com o Prettier (`eslint-config-prettier`) e reporta diferenças de formatação como erro de lint. Assim, um único `npm run lint` checa as duas coisas.
- **`argsIgnorePattern: "^_"`**: parâmetro não usado é erro, **exceto** se começar com `_`. É por isso que aparece `_req`, `_res` e `_next` no código. O Express exige o parâmetro na posição (o `errorHandler` **precisa** de 4 parâmetros), mesmo que eu não use. O `_` diz "sei que não estou usando, é de propósito".

### `eslint-disable` consciente

```ts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): RequestHandler<any> => {
```

Desativar uma regra é aceitável **quando há um motivo**, e o motivo está escrito no comentário logo acima (veja [Validação com Zod](Validacao-com-Zod.md#o-tipo-de-retorno-requesthandlerany)). Desativar sem explicação é dívida técnica escondida.

---

## TypeScript

[tsconfig.json](../tsconfig.json), os pontos principais:

| Opção | Por quê |
|---|---|
| `"strict": true` | Liga todas as checagens rigorosas. A mais importante é `strictNullChecks`: o TS me obriga a tratar `null`/`undefined`. É por isso que `findById` retorna `Trainer \| null` e o código **precisa** checar antes de usar. |
| `"target": "ES2022"` | Gera JS moderno (o Node 26 entende tudo) |
| `"module": "NodeNext"` | Segue as regras de módulos do Node |
| `"outDir": "./dist"` | Onde o JS compilado vai parar |

### O `!` (non-null assertion) nos testes

```ts
sut.execute({ trainerId: trainer.id!, ... })
```

`trainer.id` tem tipo `number | undefined` (antes de salvar, o treinador não tem id). O `!` diz ao TS: "eu garanto que aqui não é `undefined`". Nos testes isso é seguro, porque o treinador acabou de ser salvo. No código de produção, deve ser evitado: é como desligar o `strict` num ponto.

### Aliases de import (`@domain/...`)

Em vez de:

```ts
import { Pokemon } from '../../../domain/entities/Pokemon';
```

o projeto usa:

```ts
import { Pokemon } from '@domain/entities/Pokemon';
```

Configurado no `tsconfig.json`:

```json
"paths": {
  "@domain/*": ["./src/domain/*"],
  "@application/*": ["./src/application/*"],
  "@infrastructure/*": ["./src/infrastructure/*"],
  "@main/*": ["./src/main/*"]
}
```

**Vantagens:**
- Não preciso contar `../`.
- Mover um arquivo de pasta não quebra os imports dele.
- **A camada fica visível no import.** Se eu vejo `import ... from '@infrastructure/...'` dentro de `src/domain/`, sei na hora que quebrei a [Regra de Dependência](Clean-Architecture.md#a-regra-de-dependência).

**O custo (aprendi apanhando):** o `paths` é só uma informação para o **TypeScript**. Quem **executa** o código também precisa saber resolver os aliases:

| Quem executa | Como resolve `@domain` |
|---|---|
| `tsc` (build) | **Não reescreve!** O JS sai com `require('@domain/...')`. Por isso o build roda **`tsc-alias`** depois, para trocar pelos caminhos relativos. |
| `tsx` (dev) | Lê o `tsconfig.json` sozinho ✅ |
| Vitest | Não lê o `tsconfig` → aliases **repetidos** no `vitest.config.ts` |

> ⚠️ Se eu criar um alias novo, preciso atualizar o `tsconfig.json` **e** o `vitest.config.ts`.

> 📝 Alguns imports do Prisma ainda usam caminho relativo (`'../../../../generated/prisma/client'`), porque a pasta `generated/` fica fora de `src/`. Daria para criar um alias `@generated/*`.

---

## Convenções de nomes

| O quê | Convenção | Exemplo |
|---|---|---|
| Classes | `PascalCase` | `CapturePokemonUseCase` |
| Interfaces de contrato | prefixo `I` | `IPokemonRepository`, `IPokeApiGateway` |
| Use cases | `<Verbo><Coisa>UseCase` | `ReleasePokemonUseCase` |
| Factories | `make<Coisa>` | `makeCaptureController` |
| Constantes | `UPPER_SNAKE_CASE` | `MAX_TEAM_SIZE`, `POKEAPI_TIMEOUT_MS` |
| Schemas Zod | `<ação><Coisa>Schema` | `createTrainerSchema` |
| Testes | `<Unidade>.spec.ts` | `CapturePokemonUseCase.spec.ts` |
| Código | **inglês** | `trainer.specialty` |
| Mensagens ao usuário | **português** | `'Treinador não encontrado'` |
| Comentários | português, explicando o **porquê** | `// Trava a linha do treinador até o fim da transação` |

> 📝 **Inconsistências que existem hoje** (boas para lembrar ao arrumar): nomes de arquivo misturam estilos (`CapturePokemonUseCase.ts`, `prismaPokemon.repository.ts`, `poke-api-axios-gateway.ts`, `app.error.ts`); `IPgTrainerRepository` cita tecnologia; e as mensagens de sucesso das respostas estão em inglês (`'Trainer created successfully'`) enquanto as de erro estão em português.

### Comentários: o porquê, não o quê

```ts
// ❌ Ruim: repete o código
// incrementa o id
id: this.nextId++,

// ✅ Bom: explica o motivo
// Simula o autoincrement do banco
id: this.nextId++,
```

Os comentários do projeto seguem isso: "Variáveis de ambiente são sempre string: compare com 'false', não com false", "Express 5: req.query é um getter"... Cada um registra uma armadilha que eu (ou alguém) cairia de novo.

---

## Git: branches e commits

### Uma branch por aula

O histórico mostra o fluxo usado:

```
main
 ├── aula8/tabelas-e-filtros       → PR #1
 ├── aula9/prisma                  → PR #2
 ├── aula10/validacao              → PR #3
 ├── aula11/tratamento-de-erros    → PR #4
 ├── aula12/integracao             → PR #5
 └── V2                            → (captura, testes, ajustes; atual)
```

Cada funcionalidade nasce numa **branch própria** e entra na `main` por **Pull Request**. Vantagens:
- a `main` sempre tem uma versão que funciona;
- cada PR é uma "unidade de entrega" fácil de revisar e, se preciso, reverter;
- o histórico conta a história do projeto (veja o [Changelog](Changelog.md)).

### Conventional Commits

Os commits seguem (na maior parte) o padrão `tipo: descrição`:

| Tipo | Quando | Exemplo do projeto |
|---|---|---|
| `feat:` | Funcionalidade nova | `feat: adicionando funcionalidade de captura` |
| `fix:` | Correção de bug | `fix: corrigindo os erros e gateways` |
| `refactor:` | Mudança interna sem alterar comportamento | |
| `test:` | Só testes | |
| `docs:` | Só documentação | `docs: adicionando wiki do projeto` |
| `chore:` | Configuração, dependências | |

**Por que vale a pena:** dá para gerar changelog automaticamente, e lendo o `git log` eu sei o que cada commit fez sem abrir o diff.

> 📝 Commits como `enviando arquivos que ficaram pra trás` escapam do padrão. Seria `chore: adiciona arquivos esquecidos no commit anterior`. E commits que "esquecem arquivos" são sinal de que vale conferir o `git status` antes de commitar.

---

## Checklist antes de commitar

```bash
npm run lint        # formatação + qualidade
npm run typecheck   # tipos (src + tests)
npm test            # regras de negócio
git status          # esqueci algum arquivo?
```

---

## 🧠 Perguntas para me testar

<details>
<summary>Qual a diferença entre ESLint e Prettier?</summary>

O Prettier cuida da **formatação** (aparência). O ESLint encontra **problemas** de qualidade (variáveis não usadas, `any`...).
</details>

<details>
<summary>Por que <code>_req</code> e <code>_next</code> começam com <code>_</code>?</summary>

São parâmetros obrigatórios pela posição, mas não usados. O `_` faz o ESLint ignorá-los (`argsIgnorePattern: "^_"`).
</details>

<details>
<summary>Por que o build precisa de <code>tsc-alias</code>?</summary>

O `tsc` não reescreve os aliases (`@domain/...`) no JS gerado, e o Node não sabe resolvê-los. O `tsc-alias` troca por caminhos relativos.
</details>

<details>
<summary>O que o <code>strict: true</code> me obriga a fazer?</summary>

Entre outras coisas, tratar `null`/`undefined` explicitamente (`strictNullChecks`). Por isso todo `findById` precisa de um `if (!x)` antes do uso.
</details>
