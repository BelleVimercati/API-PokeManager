# 🔧 Problemas Comuns

Erros que já encontrei, ou que são fáceis de encontrar, organizados por **onde** eles aparecem. Para cada um: o sintoma, a causa e como resolver. Entender a causa importa mais que decorar a solução.

---

## 🐳 Docker e banco

### "Port 3333 is already in use" (ou 5432, ou 8080)
- **Causa:** outro processo já usa a porta. Pode ser um `npm run dev` esquecido aberto ou um Postgres instalado na máquina.
- **Solução:** fechar o outro processo ou mudar a porta no `.env` (`PORT=3334`, `POSTGRES_PORT=5433`). O Compose lê `${PORT:-3333}`: usa o valor do `.env` e, se não houver, usa `3333`.

### "Connection refused" ou "Can't reach database server"
- **Causa 1:** o Postgres ainda está subindo. Veja com `docker-compose logs postgres`.
- **Causa 2:** a `DATABASE_URL` aponta para o lugar errado. Rodando **local**, tem que ser `localhost`; dentro do **container**, tem que ser `postgres`. Mais no [Guia de Instalação](Guia-de-Instalacao.md#a-pegadinha-do-database_url-localhost-vs-postgres).
- **Causa 3:** usuário ou senha do `.env` diferentes dos que o volume foi criado. O Postgres só usa `POSTGRES_USER`/`POSTGRES_PASSWORD` **na primeira vez** que o volume é criado. Se mudei depois, preciso recriar o volume com `docker-compose down -v` (⚠️ isso apaga os dados).

### Quero zerar tudo
```bash
docker-compose down -v   # remove containers E volumes (banco limpo)
docker-compose up --build
```

---

## 🗄️ Prisma

### `Cannot find module '../../../../generated/prisma/client'`
- **Causa:** o client do Prisma não foi gerado. A pasta `generated/` não vai para o Git.
- **Solução:** `npx prisma generate`. Preciso rodar de novo **toda vez** que mudar o `schema.prisma`.

### Mudei o schema e o TypeScript não reconhece o campo novo
- **Causa:** a mesma, o client ficou desatualizado.
- **Solução:** `npx prisma migrate dev --name nome_da_mudanca`. Ele cria a migration, aplica e já roda o `generate`.

### `relation "pokemons" already exists` no `migrate deploy`
- **Causa:** as tabelas foram criadas por outro meio (um `init.sql` antigo, por exemplo), e o Prisma tenta criá-las de novo. Isso aconteceu na transição do `pg` para o Prisma.
- **Solução:** com o Prisma, **as migrations são a única fonte da estrutura do banco**. Para um banco que já tem as tabelas, marco a migration como aplicada sem rodá-la:
  ```bash
  npx prisma migrate resolve --applied 20261012011948_create_users_table
  ```

### Log do Postgres: `relation "_prisma_migrations" does not exist`
- **Não é erro!** Na primeira execução, o Prisma procura a tabela de controle, não acha e então a cria. Pode ignorar.

### Erro `P2025` (registro não encontrado)
- **Causa:** `update` ou `delete` do Prisma num id que não existe. Diferente do SQL puro, em que um `UPDATE` sem linhas simplesmente não faz nada, o Prisma **lança erro**.
- **No projeto:** os use cases chamam `findById` antes, então normalmente isso vira 404 antes de chegar ao Prisma. Se escapar (por exemplo, o registro foi apagado entre o `findById` e o `delete`), o `PrismaErrorMapper` converte em 404.

---

## 🐳 Prisma no Docker

| Sintoma | Causa | Solução (já aplicada no Dockerfile) |
|---|---|---|
| `Error loading shared library libssl` | Alpine não tem OpenSSL | `apk add --no-cache openssl` |
| `Query engine library not found` | `tsc` não copia o binário `.node` | `COPY ... generated/prisma/*.node ./dist/generated/prisma/` |
| `prisma: not found` no container | CLI estava em `devDependencies` e o runner instala com `--omit=dev` | Mover `prisma` para `dependencies` |
| `Environment variable not found: DATABASE_URL` no build | `prisma.config.ts` exige a variável | Passar um valor provisório só no `generate` |

---

## 🌐 PokéAPI

### Toda captura ou busca retorna `503`
- **Causa:** a PokéAPI está fora do ar, lenta (mais de 3s) ou estou sem internet. O gateway converte qualquer falha de rede em `ServiceUnavailableError`.
- **Solução:** usar o mock, com `USE_EXTERNAL_API=false` no `.env`, e reiniciar o servidor.

### Com o mock ligado, só três Pokémons funcionam
- **Comportamento esperado.** O [InMemoryPokemonGateway](../src/infrastructure/providers/in-memory-pokemon-gateway.ts) só conhece `pikachu`, `charmander` e `bulbasaur`. Qualquer outro nome retorna 404.

### Coloquei `USE_EXTERNAL_API=False` e continua chamando a API real
- **Causa:** a comparação é com a string exata `'false'`, minúscula.

---

## ⚙️ TypeScript, build e Express

### `Cannot find module '@domain/...'` ao rodar `npm start`
- **Causa:** o `tsc` **não reescreve** os aliases dos imports. O JS compilado continua com `require('@domain/...')`, e o Node não sabe o que é isso.
- **Solução:** o script `build` roda `tsc-alias` depois do `tsc`. Se compilei só com `tsc`, preciso rodar `npm run build`.

### `ENOENT ... openapi.json` ao rodar o build
- **Causa:** o `tsc` só copia `.ts` → `.js`. Arquivos `.json` soltos não vão para o `dist/`.
- **Solução:** o script `build` copia o `openapi.json` à mão no final. É só usar `npm run build`.

### `TypeError: Cannot set property query of #<IncomingMessage> which has only a getter`
- **Causa:** no **Express 5**, `req.query` é um getter e não pode ser reatribuído com `req.query = ...`.
- **Solução (já aplicada):** o [validate-request.ts](../src/infrastructure/http/middlewares/validate-request.ts) usa `Object.defineProperty(req, 'query', { value: query, writable: true })`.

### Erros de Prettier `Insert ␍` em todas as linhas
- **Causa:** o `.prettierrc` tem `"endOfLine": "crlf"` (padrão Windows). Um arquivo salvo com `LF` (Linux/Mac) é acusado em todas as linhas.
- **Solução:** `npx prettier --write .` ou configurar o editor para CRLF. Se o projeto passar a ser editado em outros sistemas, vale considerar `"endOfLine": "auto"` ou um `.gitattributes`.

### A resposta de erro veio em HTML, não em JSON
- **Causa:** a requisição caiu numa rota inexistente e o handler de 404 não estava registrado, ou estava registrado **antes** das rotas.
- **No projeto:** o [server.ts](../src/main/server.ts) registra, nesta ordem: rotas → handler de 404 → `errorHandler`. **A ordem dos `app.use` importa** no Express.

---

## 🧪 Testes

### `Cannot find module '@application/...'` só nos testes
- **Causa:** o Vitest não lê os `paths` do `tsconfig.json`.
- **Solução:** os aliases estão **repetidos** no [vitest.config.ts](../vitest.config.ts). Se eu criar um alias novo, preciso adicioná-lo nos dois lugares.

### `npm test` passa mas `npm run typecheck` falha
- **Causa:** o Vitest (via esbuild) **remove os tipos sem checá-los**. Um teste com erro de tipo pode rodar e passar.
- **Solução:** sempre rodar `npm run typecheck` também. Ele usa o `tsconfig.test.json`, que inclui a pasta `tests/`.

---

## 🧠 Perguntas para me testar

<details>
<summary>Mudei o <code>POSTGRES_PASSWORD</code> no <code>.env</code> e agora o banco recusa a senha. Por quê?</summary>

O Postgres só usa essas variáveis quando o volume é criado pela primeira vez. O volume antigo continua com a senha antiga. É preciso recriá-lo (`down -v`) ou alterar a senha dentro do banco.
</details>

<details>
<summary>Por que o <code>npm test</code> pode passar com erro de tipo?</summary>

O Vitest transpila com esbuild, que só apaga as anotações de tipo, sem verificá-las. Quem checa tipos é o `tsc` (`npm run typecheck`).
</details>
