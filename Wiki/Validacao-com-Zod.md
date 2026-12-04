# ✅ Validação com Zod

## O conceito

### "Nunca confie na entrada"

Tudo que chega numa API vem de fora e pode estar **errado**, por engano (um front com bug, um typo no Postman) ou por **má intenção**. Por exemplo:

```json
{ "name": "", "email": "não-é-email", "specialty": 42 }
```

Sem validação, esses dados viajam até o banco e explodem lá, como um erro 500 genérico, ou pior: são **salvos** e corrompem os dados.

### Validar na borda

> A validação de **formato** acontece na **entrada do sistema** (a "borda"), antes de qualquer lógica.

```
requisição ──► [ validateRequest ] ──► controller ──► use case ──► banco
                    │
                    └─ inválido? para AQUI com 400. Controller, use case e banco nem são chamados.
```

### Dois tipos de validação

| Tipo | Pergunta | Onde fica | Exemplo |
|---|---|---|---|
| **Formato** (sintática) | "O dado tem a forma certa?" | Camada HTTP (Zod) | `name` é texto com 3+ caracteres? `pokemonId` é UUID? |
| **Negócio** (semântica) | "O dado faz sentido para o sistema?" | Use case | O treinador existe? O time tem vaga? O e-mail já está em uso? |

O Zod **não sabe** se um treinador existe, porque isso exigiria consultar o banco. E o use case não deveria se preocupar se `trainerId` chegou como `"abc"`. Cada um cuida do seu.

### O que é o Zod

O [Zod](https://zod.dev/) é uma biblioteca em que eu **descrevo o formato** esperado (um **schema**) e ela:
1. **valida** o dado;
2. **transforma** o dado (trim, minúsculas, string → número);
3. devolve **todos** os erros encontrados, não só o primeiro;
4. **gera o tipo TypeScript** do dado (`z.infer<typeof schema>`).

---

## Por que usei aqui

- **Antes do Zod**, os controllers faziam `const { name } = req.body` e mandavam direto para o use case. Um `GET /trainers/abc` virava `findById(NaN)` e chegava ao Prisma.
- Fazer `if (!name) ... if (typeof name !== 'string') ... if (name.length < 3) ...` em cada controller repete código, e cada um acaba com uma mensagem de erro diferente.
- Com Zod + um middleware, a validação fica **declarativa** (descrevo *o que* quero, não *como* checar), **centralizada** e com **respostas de erro padronizadas**.

---

## Como está no código

### 1. Os schemas

Ficam em `src/infrastructure/http/schemas/`. Exemplo do [trainer-schemas.ts](../src/infrastructure/http/schemas/trainer-schemas.ts):

```ts
export const createTrainerSchema = z.object({
  name: z
    .string({ error: 'O nome é obrigatório' })
    .trim()
    .min(3, 'O nome deve ter no mínimo 3 caracteres')
    .max(100, 'O nome deve ter no máximo 100 caracteres'),
  email: z
    .email('O e-mail deve ser válido')
    .max(150, 'O e-mail deve ter no máximo 150 caracteres')
    .optional(),
  specialty: z.string(...).trim().min(1, ...).max(100, ...).optional(),
});
```

Detalhes que valem lembrar:

- **A ordem importa.** O Zod aplica as regras na ordem escrita. `.trim()` **antes** de `.min(3)`: senão `"  ab  "` (6 caracteres com espaços) passaria no mínimo e seria salvo como `"ab"`.
- **Os limites batem com o banco.** `max(100)` no nome ↔ `VARCHAR(100)` no Prisma. Se o Zod deixasse passar 150 caracteres, o banco recusaria com um erro feio. A validação na borda devolve uma mensagem clara antes.
- **`.optional()`** permite que o campo não venha (`undefined`).

### 2. Reaproveitando schemas

```ts
// PUT: todos os campos do create, mas opcionais, e pelo menos um
export const updateTrainerSchema = createTrainerSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Pelo menos um campo deve ser fornecido para atualização',
  });

// Params do DELETE: os do trainerId + o pokemonId
export const teamPokemonParamsSchema = trainerIdRouteParamsSchema.extend({
  pokemonId: z.uuid('O id do Pokémon deve ser um UUID válido'),
});
```

| Método | Faz o quê |
|---|---|
| `.partial()` | Torna todos os campos opcionais |
| `.extend({...})` | Adiciona campos a um schema existente |
| `.pick({ campo: true })` | Pega só alguns campos |
| `.refine(fn, msg)` | Regra customizada que os métodos prontos não cobrem |

Se a regra do nome mudar (por exemplo, mínimo de 2), muda **num lugar só**, e o create e o update acompanham.

### 3. Transformação: o Zod também "limpa" os dados

```ts
// pokedex-schemas.ts e capturePokemonSchema
name: z.string(...).trim().min(1, ...).toLowerCase()
```

O usuário manda `"  Pikachu "` e o controller recebe `"pikachu"`. A PokéAPI só aceita minúsculas, então a normalização acontece **na entrada**, uma vez só.

```ts
// trainerIdParamsSchema
id: z.coerce.number().int().positive()
```

**Params e query sempre chegam como string** (`req.params.id === "1"`, não `1`). O `z.coerce.number()` converte antes de validar:

| Entrada | `coerce.number()` | `.int()` | `.positive()` | Resultado |
|---|---|---|---|---|
| `"1"` | 1 | ✅ | ✅ | `1` |
| `"abc"` | NaN | ❌ | | 400 |
| `"1.5"` | 1.5 | ❌ | | 400 |
| `"0"` | 0 | ✅ | ❌ | 400 |
| `"-3"` | -3 | ✅ | ❌ | 400 |

### 4. O middleware `validateRequest`

[validate-request.ts](../src/infrastructure/http/middlewares/validate-request.ts) é uma **função que recebe os schemas e devolve um middleware**. Isso é uma *higher-order function* ou *factory* de middleware:

```ts
export const validateRequest = (schemas: { body?, query?, params? }) => {
  return async (req, _res, next) => {
    try {
      if (schemas.body)   req.body = await schemas.body.parseAsync(req.body);
      if (schemas.query)  { /* defineProperty, veja abaixo */ }
      if (schemas.params) req.params = await schemas.params.parseAsync(req.params);
      next();                         // ✅ tudo certo, segue para o controller
    } catch (error) {
      if (error instanceof ZodError) {
        const issueDetails = error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        return next(new AppError('Dados de entrada inválidos', 400, issueDetails));
      }
      next(error);
    }
  };
};
```

E a rota diz **qual schema valida qual parte**:

```ts
router.post(
  '/:trainerId/captures',
  validateRequest({ params: trainerIdRouteParamsSchema, body: capturePokemonSchema }),
  (req, res) => captureController.capture(req, res),
);
```

Pontos-chave:

- **O dado validado substitui o original** (`req.body = await parse(...)`). Então o controller recebe a versão **transformada**: com trim, minúsculas, número em vez de string, sem campos desconhecidos.
- **`next(erro)`** pula todos os middlewares normais e vai direto para o `errorHandler`. É assim que o erro de validação chega à resposta padronizada.
- **`issue.path.join('.')`** transforma o caminho do erro em texto: `['address', 'city']` → `"address.city"`.

### 5. A resposta de erro

```json
{
  "status": "error",
  "message": "Dados de entrada inválidos",
  "details": [
    { "field": "name", "message": "O nome deve ter no mínimo 3 caracteres" },
    { "field": "email", "message": "O e-mail deve ser válido" }
  ]
}
```

Todos os problemas de uma vez: quem usa a API corrige tudo numa tentativa, em vez de descobrir um erro por vez.

---

## Pegadinhas que encontrei

### Express 5: `req.query` é somente leitura

```ts
req.query = validado;   // ❌ TypeError no Express 5
Object.defineProperty(req, 'query', { value: validado, writable: true }); // ✅
```

No Express 5, `req.query` virou um **getter** (calculado a partir da URL a cada acesso). Não dá para atribuir, mas dá para **redefinir a propriedade** no objeto `req`.

### O tipo de retorno `RequestHandler<any>`

Sem o `<any>`, o TypeScript usa o tipo do middleware para os handlers seguintes e "esquece" que a rota `/:id` tem `req.params.id`. O comentário no arquivo explica isso, e o `eslint-disable` ao lado é consciente.

### Zod 4 mudou a API

| Zod 3 | Zod 4 (usado aqui) |
|---|---|
| `z.string({ required_error: '...' })` | `z.string({ error: '...' })` |
| `z.string().email()` | `z.email()` |
| `z.string().uuid()` | `z.uuid()` |

Tutoriais antigos na internet usam a sintaxe do 3, então preciso ter cuidado ao copiar exemplos.

### Mensagens padrão em inglês

O `trainerIdRouteParamsSchema` não tem mensagem customizada no `.number()` e no `.int()`. Um `/trainers/abc/team` devolve a mensagem **padrão do Zod**, em inglês ("Invalid input: expected number, received NaN"). Já o `trainerIdParamsSchema` tem todas customizadas. É uma inconsistência pequena para corrigir.

### O `.refine()` no objeto inteiro tem `field` vazio

O erro de "pelo menos um campo" não pertence a nenhum campo específico, então o `path` é `[]` e o `field` sai como `""`. Para apontar um campo, existe a opção `path: ['name']` no refine.

### E-mail não é normalizado

O e-mail não passa por `.trim()` nem `.toLowerCase()`. `Ash@Pokemon.com` e `ash@pokemon.com` são considerados **diferentes** pelo `UNIQUE` do banco. Seria uma melhoria adicionar `.toLowerCase()`.

---

## O use case também valida?

Sim, um pouco. O [CreateTrainerUseCase](../src/application/use-cases/Trainer/CreateTrainerUseCase.ts) tem:

```ts
if (!data.name?.trim()) throw new AppError('O nome do treinador é obrigatório.', 400);
```

Parece redundante com o Zod, mas o use case **não sabe** que existe um Zod na frente dele. Se um dia ele for chamado por outro caminho (um script, um teste, uma fila), a regra mínima continua valendo. É **defesa em profundidade**: o essencial vale em qualquer caminho, e a borda faz a validação completa e amigável.

---

## 🧠 Perguntas para me testar

<details>
<summary>Qual a diferença entre validação de formato e de negócio? Dê um exemplo de cada.</summary>

Formato: o dado tem a forma certa? (`pokemonId` é UUID?). Fica no Zod. Negócio: o dado faz sentido no sistema? (o treinador existe? o time tem vaga?). Fica no use case.
</details>

<details>
<summary>Por que <code>z.coerce.number()</code> nos params?</summary>

Porque params e query chegam sempre como string. O `coerce` converte `"1"` em `1` antes de validar.
</details>

<details>
<summary>Por que o <code>.trim()</code> vem antes do <code>.min(3)</code>?</summary>

Porque o Zod aplica na ordem. Sem isso, espaços contariam no tamanho mínimo.
</details>

<details>
<summary>Como o erro do Zod chega à resposta HTTP?</summary>

O middleware captura o `ZodError`, converte em `AppError(400, details)` e chama `next(erro)`. O Express pula para o `errorHandler`, que monta o JSON.
</details>

<details>
<summary>Por que o controller recebe <code>"pikachu"</code> se o usuário mandou <code>" Pikachu "</code>?</summary>

O middleware substitui `req.body` pelo resultado do `parseAsync`, que já aplicou `trim` e `toLowerCase`.
</details>
