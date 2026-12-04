# ⚠️ Tratamento de Erros

## O conceito

### O problema sem tratamento centralizado

Sem estratégia, cada controller acaba assim:

```ts
async capture(req, res) {
  try {
    const pokemon = await this.useCase.execute(...);
    return res.status(201).json(pokemon);
  } catch (error) {
    if (error.message === 'Treinador não encontrado') return res.status(404).json({ erro: error.message });
    if (error.message.includes('cheio')) return res.status(409).json({ msg: error.message });
    return res.status(500).json({ error: 'Erro' });
  }
}
```

Problemas:
- `try/catch` repetido em **todo** método de **todo** controller;
- decidir o status **comparando texto da mensagem** é frágil (mudou a frase, quebrou);
- cada controller inventa um formato (`erro`, `msg`, `error`...);
- é fácil esquecer um caso e vazar o *stack trace* para o cliente.

### A solução: erros tipados + um handler global

1. **Erros como classes.** Cada tipo de problema é uma classe que **já sabe seu status HTTP**: `NotFoundError` = 404, `ConflictError` = 409...
2. **Quem detecta o problema só lança** (`throw`). Ninguém no meio do caminho precisa capturar.
3. **Um único middleware** (`errorHandler`) recebe **todos** os erros e decide a resposta.

---

## Por que usei aqui

- Os use cases ficam limpos: `if (!trainer) throw new NotFoundError('Treinador')` e pronto.
- Os controllers **não têm nenhum `try/catch`**. (Veja abaixo como isso funciona no Express 5.)
- **Formato de erro único** em toda a API: o cliente sempre sabe onde está a mensagem.
- **Erros desconhecidos nunca vazam detalhes internos**: viram um 500 genérico, e o detalhe vai só para o log do servidor.

---

## A hierarquia de erros

Em [src/domain/errors/](../src/domain/errors/):

```
Error (nativo do JS)
└── AppError                  statusCode configurável (padrão 400) + details opcional
    ├── NotFoundError         404  "<Entidade> não encontrado"
    ├── ConflictError         409
    ├── ServiceUnavailableError 503 "Serviço indisponível no momento"
    └── UnauthorizedError     401  "Não autorizado"  (ainda não usado; preparado para autenticação)
```

```ts
export class AppError extends Error {
  constructor(message: string, statusCode = 400, details?: unknown) { ... }
}

export class NotFoundError extends AppError {
  constructor(entityName: string, message?: string) {
    super(message ?? `${entityName} não encontrado`, 404);
  }
}
```

### Por que subclasses e não só `new AppError('...', 404)`?

```ts
throw new AppError('Treinador não encontrado', 404);   // funciona, mas...
throw new NotFoundError('Treinador');                   // ✅ mais claro
```

- **Expressa a intenção:** lendo o código, sei que tipo de falha é sem decorar números HTTP.
- **Padroniza mensagens:** `NotFoundError('Treinador')` e `NotFoundError('Pokémon')` seguem o mesmo molde.
- **Permite `instanceof`:** nos testes, `rejects.toBeInstanceOf(ConflictError)` é bem mais robusto que comparar a mensagem.

### Que status usar?

| Status | Significado | Exemplos no projeto |
|---|---|---|
| `400 Bad Request` | A requisição está malformada | Zod falhou, JSON quebrado, FK inválida (P2003) |
| `401 Unauthorized` | Não sei quem você é | (reservado para quando houver login) |
| `404 Not Found` | O recurso não existe | Treinador, Pokémon, rota |
| `409 Conflict` | A requisição é válida, mas conflita com o **estado atual** | Time cheio, e-mail já usado |
| `500 Internal Server Error` | Bug nosso | Qualquer erro inesperado |
| `503 Service Unavailable` | Uma dependência está fora | PokéAPI caiu ou demorou |

> 💡 **400 vs 409:** "time cheio" não é 400 porque a requisição em si está **correta**. O problema é o **estado** do time naquele momento. Se o treinador soltar um Pokémon, a mesmíssima requisição passa a funcionar. Isso é a definição de conflito.

> 💡 **500 vs 503:** 500 diz "o erro é nosso". 503 diz "nós estamos bem, mas alguém de quem dependemos não está; tente mais tarde". Ajuda quem consome a API a decidir se vale tentar de novo.

---

## O `errorHandler`

[errorHandler.ts](../src/infrastructure/http/middlewares/errorHandler.ts). Um **middleware de erro** no Express é reconhecido por ter **4 parâmetros** `(error, req, res, next)`. Mesmo sem usar o `next`, ele precisa estar na assinatura, por isso o nome `_next` (o `_` avisa o ESLint que o parâmetro é proposital).

Ele testa o erro em camadas, da mais específica à mais genérica:

```ts
// 1. Nossos erros (AppError e filhos) → usa o statusCode do próprio erro
if (error instanceof AppError) { ... res.status(error.statusCode) ... }

// 2. ZodError cru → 400 com details  (rede de segurança: o validateRequest já converte)
if (error instanceof ZodError) { ... }

// 3. Erro conhecido do Prisma → traduz pelo código (P2002, P2025, P2003)
if (error instanceof Prisma.PrismaClientKnownRequestError) { ... PrismaErrorMapper ... }

// 4. JSON malformado (lançado pelo express.json()) → 400
if (error instanceof SyntaxError && error.type === 'entity.parse.failed') { ... }

// 5. Qualquer outra coisa → loga e responde 500 genérico
console.error('💥 [Unhandled System Error]:', error);
return res.status(500).json({ status: 'error', message: 'Erro interno do servidor' });
```

O passo 5 é **essencial para segurança**: um erro inesperado pode conter SQL, caminhos de arquivo, nomes de tabela. O cliente recebe só "Erro interno do servidor", e o detalhe completo fica no log, para mim.

### A ordem de registro no `server.ts` importa

```ts
app.use(express.json());
app.use('/api/docs', ...);
app.use('/api/v1/pokedex', pokedexRoutes);
app.use('/api/v1/trainers', trainerRoutes);
app.use((_req, _res, next) => next(new NotFoundError('Rota', 'Rota não encontrada')));  // 404
app.use(errorHandler);                                                                   // SEMPRE por último
```

O Express percorre os middlewares **na ordem**. O handler de 404 só é alcançado se nenhuma rota respondeu. O `errorHandler` precisa ser o último para receber os erros de todo mundo.

### Como os erros chegam lá sem `try/catch`? (Express 5)

No **Express 4**, se um handler `async` lançasse um erro, a Promise rejeitada era **ignorada**: a requisição ficava pendurada até dar timeout. Era obrigatório escrever `try/catch` + `next(error)` em todo lugar, ou usar a lib `express-async-errors`.

No **Express 5** (que este projeto usa), **se o handler retorna uma Promise rejeitada, o Express chama `next(erro)` automaticamente**. Por isso os controllers podem simplesmente não tratar erros:

```ts
router.get('/:id', validate, (req, res) => trainerController.getById(req, res));
//                                        └── retorna Promise; se rejeitar, vai pro errorHandler
```

> ⚠️ Isso só funciona porque a arrow function **retorna** a Promise. Se eu escrevesse `(req, res) => { trainerController.getById(req, res); }` (com chaves e sem `return`), a Promise se perderia e o erro não chegaria ao handler.

---

## Erros do Prisma: duas camadas de tradução

O Prisma lança `PrismaClientKnownRequestError` com um **código**:

| Código | Significado | Vira |
|---|---|---|
| `P2002` | Violação de `UNIQUE` | `409 Conflict` |
| `P2025` | Registro não encontrado no `update`/`delete` | `404 Not Found` |
| `P2003` | Violação de FK | `400 Bad Request` |
| outro | | `500` |

Essa tradução acontece em **dois lugares**, e entender o porquê foi importante:

### 1. No repositório (específico)

[prismaTrainers.repository.ts](../src/infrastructure/database/prisma/prismaTrainers.repository.ts):

```ts
try {
  await prisma.trainer.create(...);
} catch (error) {
  if (isUniqueViolation(error)) {
    throw new ConflictError('Já existe um Treinador cadastrado com este e-mail.');
  }
  throw error;
}
```

O repositório **sabe** que, na tabela de treinadores, a única coluna `UNIQUE` é o e-mail, então dá uma mensagem precisa.

### 2. No `PrismaErrorMapper` (genérico)

[prisma-error-mapper.ts](../src/infrastructure/database/prisma/prisma-error-mapper.ts) é a **rede de segurança** para qualquer erro do Prisma que escape sem tratamento. A mensagem é genérica ("Já existe um registro cadastrado com este email"), mas o status é correto.

### Por que o use case checa o e-mail E o repositório também trata o P2002?

```ts
// CreateTrainerUseCase
const trainerWithEmail = await this.trainerRepository.findByEmail(data.email);
if (trainerWithEmail) throw new ConflictError(...);
```

É a mesma lógica da [Concorrência na Captura](Concorrencia-na-Captura.md): duas requisições simultâneas com o mesmo e-mail passariam juntas pelo `findByEmail` (ambas veem "não existe"). Só o `UNIQUE` do banco barra a segunda. A checagem do use case é para o **caso comum** (mensagem clara, sem depender do banco); o `catch` do P2002 é para o **caso raro** (corrida).

---

## Erros da PokéAPI

O gateway converte falhas de rede em `ServiceUnavailableError` (503) e o "não existe" em `null` (que o use case transforma em 404). Detalhes em [Integração com a PokéAPI](Integracao-com-a-PokeAPI.md#tratamento-de-erros-o-que-vira-o-quê).

---

## O formato da resposta de erro

```json
{ "status": "error", "message": "O treinador já possui 6 Pokémons no time" }
```

Com `details` apenas quando existe (validação):

```json
{
  "status": "error",
  "message": "Dados de entrada inválidos",
  "details": [{ "field": "name", "message": "O nome do Pokémon é obrigatório" }]
}
```

O status HTTP vai **no cabeçalho** da resposta, não no corpo.

> 📝 Nas minhas anotações antigas (`doc/Anotations.md`), o exemplo de resposta tinha um campo `statusCode` no corpo. O código atual **não** inclui esse campo. A anotação ficou desatualizada.

---

## Pontos de atenção

- **`AppError` tem status padrão 400.** Um `new AppError('algo')` sem status vira 400. Para erros inesperados, é melhor deixar o erro nativo subir e virar 500, como o gateway faz com erros que não vieram do Axios.
- **O erro de "Treinador sem id" no `update`** do repositório é um `Error` comum, de propósito: se acontecer, é bug de programação, e o certo é virar 500 e aparecer no log.
- **Erros no domínio carregam status HTTP.** É uma concessão pragmática à Clean Architecture "pura", discutida em [Clean Architecture](Clean-Architecture.md#pontos-de-atenção-o-que-eu-aprendi).

---

## 🧠 Perguntas para me testar

<details>
<summary>Por que os controllers não têm try/catch?</summary>

No Express 5, uma Promise rejeitada retornada por um handler é encaminhada automaticamente para o `errorHandler`. Os erros já carregam seu status, então ninguém precisa interceptá-los.
</details>

<details>
<summary>Como o Express sabe que um middleware é de erro?</summary>

Pela assinatura com 4 parâmetros: `(error, req, res, next)`.
</details>

<details>
<summary>Time cheio é 400 ou 409? Por quê?</summary>

409. A requisição está correta; o problema é o estado atual do recurso. Depois de soltar um Pokémon, a mesma requisição funciona.
</details>

<details>
<summary>Por que o erro 500 responde só "Erro interno do servidor"?</summary>

Para não vazar detalhes internos (SQL, caminhos, stack trace). O detalhe vai para o log do servidor.
</details>

<details>
<summary>Se o use case já checa e-mail duplicado, por que tratar o P2002?</summary>

Por causa de cadastros simultâneos: os dois passam pela checagem do use case, e só o `UNIQUE` do banco barra o segundo.
</details>
