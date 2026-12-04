# 📜 Histórico das Migrations

## O conceito

Uma **migration** é um arquivo que descreve **uma mudança na estrutura do banco** (criar tabela, adicionar coluna, mudar uma FK...). As migrations ficam em ordem cronológica e são versionadas no Git junto com o código.

Pense nelas como **commits do banco de dados**:

| Git | Migrations |
|---|---|
| Cada commit descreve uma mudança no código | Cada migration descreve uma mudança no banco |
| `git log` mostra a história | A pasta `prisma/migrations/` mostra a história |
| Qualquer pessoa clona e tem o mesmo código | Qualquer pessoa roda `migrate deploy` e tem o mesmo banco |

### Por que não alterar o banco na mão?

Se eu crio uma coluna pelo pgAdmin, essa mudança existe **só no meu banco**. A pessoa que clonar o projeto, o container Docker e o servidor de produção não sabem dela. A migration transforma a mudança em **código reproduzível**.

### Como o Prisma controla isso

- Cada pasta em `prisma/migrations/` tem um nome `AAAAMMDDHHMMSS_descricao` e um `migration.sql`.
- O Prisma cria no banco uma tabela `_prisma_migrations` e anota cada migration aplicada.
- `migrate deploy` compara a pasta com a tabela e roda **só as que faltam**, na ordem.
- O arquivo `migration_lock.toml` registra o provider (`postgresql`). Ele impede aplicar migrations escritas para outro banco.

> ⚠️ **Regra de ouro: nunca editar uma migration que já foi aplicada em algum lugar.** O Prisma guarda um checksum, e editar quebra a consistência. Se errei, crio uma migration **nova** que corrige.

---

## A linha do tempo do banco

### 1️⃣ `20261012011948_create_users_table`: o ponto de partida

```sql
CREATE TABLE "pokemons" ( id UUID, name VARCHAR(100), type VARCHAR(50), level INTEGER DEFAULT 1 );
CREATE TABLE "trainers" ( id SERIAL, nome VARCHAR(100), email VARCHAR(150), especialidade VARCHAR(100) );
CREATE UNIQUE INDEX "trainers_email_key" ON "trainers"("email");
```

**Contexto:** foi a migração do `pg` (SQL puro + `init.sql`) para o Prisma (aula 9). O schema inicial reproduz exatamente as tabelas que já existiam. Por isso as colunas do treinador estão em português.

Nessa época, `pokemons` era um **catálogo local** (nome, tipo, nível), independente de treinadores.

> 📝 **Lição de nomenclatura:** o nome diz `create_users_table`, mas a migration cria `pokemons` e `trainers`. Não existe tabela `users`! O nome foi um descuido no `migrate dev --name`. Como a migration já foi aplicada, não dá para renomear sem complicação. Fica de lição: **o nome da migration é documentação**, vale pensar nele.

### 2️⃣ `20261013120000_add_pokeapi_fields_to_pokemons`: começa a integração

```sql
ALTER TABLE "pokemons" ADD COLUMN "base_experience" INTEGER,
                       ADD COLUMN "height" INTEGER,
                       ADD COLUMN "sprite_url" VARCHAR(255),
                       ADD COLUMN "weight" INTEGER;
```

**Contexto:** aula 12, integração com a PokéAPI. A primeira ideia foi *enriquecer* o catálogo local com dados vindos de lá. Todas as colunas são **nullable**, porque as linhas que já existiam não tinham esses dados.

> 💡 **Por que nullable?** Adicionar uma coluna `NOT NULL` sem `DEFAULT` numa tabela com linhas falha: o banco não sabe o que colocar nas linhas antigas. Quem adiciona coluna em tabela com dados precisa escolher entre `NULL`, um `DEFAULT` ou preencher os dados antes.

### 3️⃣ `20261013204405_add_trainer_to_pokemons`: Pokémon ganha dono

```sql
ALTER TABLE "pokemons" ADD COLUMN "trainer_id" INTEGER;
CREATE INDEX "pokemons_trainer_id_idx" ON "pokemons"("trainer_id");
ALTER TABLE "pokemons" ADD CONSTRAINT "pokemons_trainer_id_fkey"
  FOREIGN KEY ("trainer_id") REFERENCES "trainers"("id") ON DELETE SET NULL;
```

**Contexto:** começo da funcionalidade de captura. O Pokémon passa a poder pertencer a um treinador.

- `trainer_id` ainda é **nullable**, porque os Pokémons do catálogo antigo não tinham dono.
- `ON DELETE SET NULL`: se o treinador sumir, o Pokémon fica sem dono (volta para o "catálogo").
- Já veio com **índice**, pensando nas consultas por treinador.

### 4️⃣ `20261013230000_pokemons_as_captures`: a virada de modelo

```sql
DELETE FROM "pokemons";   -- ⚠️ apaga tudo!

ALTER TABLE "pokemons"
  DROP COLUMN "base_experience", DROP COLUMN "height", DROP COLUMN "type", DROP COLUMN "weight",
  ADD COLUMN "pokedex_id" INTEGER NOT NULL,
  ADD COLUMN "hp" INTEGER NOT NULL, ... (todos os stats),
  ADD COLUMN "types" TEXT[],
  ADD COLUMN "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "trainer_id" SET NOT NULL;

-- FK recriada com CASCADE
FOREIGN KEY ("trainer_id") REFERENCES "trainers"("id") ON DELETE CASCADE;
```

**Contexto:** ao reler o enunciado, ficou claro que **a PokéAPI é a fonte dos dados** e o banco guarda só as capturas (commit *"corrigindo discrepâncias em relação ao enunciado"*). A tabela mudou de significado:

| Antes (catálogo) | Depois (capturas) |
|---|---|
| `type` (um tipo, texto) | `types` (array: Pokémon pode ter 2 tipos) |
| `base_experience`, `height`, `weight` | removidos: são da espécie, a Pokédex consulta ao vivo |
| sem stats | 6 stats `NOT NULL` (snapshot da captura) |
| `pokedex_id` não existia | obrigatório: liga a captura à espécie na PokéAPI |
| `trainer_id` opcional, `SET NULL` | obrigatório, `CASCADE`: captura sem dono não existe |
| | `captured_at` para ordenar o time |

**Por que o `DELETE FROM "pokemons"`?** As colunas novas são `NOT NULL` sem default, e as linhas antigas eram dados de teste no formato velho, sem stats e sem dono. Não havia como preencher de forma sensata. Apagar foi aceitável **porque era ambiente de desenvolvimento**. O comentário no topo do SQL explica isso, e esse é o tipo de comentário que uma migration destrutiva **precisa** ter.

> ⚠️ Em produção, com dados reais, isso **jamais** seria feito assim. O caminho seria uma migration em etapas: (1) adicionar as colunas como nullable, (2) preencher os dados com um script, (3) só então aplicar `NOT NULL`. Esse padrão se chama *expand and contract*.

> 📝 Repare que o timestamp `20261013230000` é "redondo". Essa migration provavelmente foi escrita/ajustada à mão (para incluir o `DELETE` e o comentário) em vez de gerada 100% pelo `migrate dev`. Isso é válido: o `migration.sql` é SQL comum e pode ser editado **antes** de ser aplicado.

---

## Fluxo de trabalho com migrations

```bash
# 1. Editei o prisma/schema.prisma
# 2. Gero e aplico a migration no meu banco de dev:
npx prisma migrate dev --name add_level_to_trainers
#    → cria prisma/migrations/<timestamp>_add_level_to_trainers/migration.sql
#    → aplica no banco
#    → roda prisma generate
# 3. Abro o migration.sql e CONFIRO o SQL gerado (sempre!)
# 4. Commit do schema + da pasta da migration juntos
```

Do outro lado (quem clona, o Docker, produção):

```bash
npx prisma migrate deploy   # aplica só o que falta
```

### Comandos úteis de emergência

| Comando | Quando usar |
|---|---|
| `npx prisma migrate status` | Ver quais migrations foram ou não aplicadas |
| `npx prisma migrate resolve --applied <nome>` | O banco já tem a mudança (feita por outro meio); só marcar como aplicada |
| `npx prisma migrate reset` | ⚠️ **Apaga o banco** e reaplica tudo do zero (só em dev!) |

### Shadow database

O `migrate dev` cria um **banco temporário** (*shadow database*), aplica todas as migrations nele e compara com o schema, para detectar diferenças e gerar o SQL. Depois apaga esse banco. Por isso aparecem logs de criação e remoção de banco no Postgres durante o `migrate dev`. É normal.

---

## 🧠 Perguntas para me testar

<details>
<summary>Por que não posso editar uma migration que já foi aplicada?</summary>

Os outros ambientes já a aplicaram na versão antiga e não vão rodá-la de novo. O Prisma também detecta a alteração pelo checksum. O certo é criar uma migration nova com a correção.
</details>

<details>
<summary>Por que as colunas da migration 2 são nullable?</summary>

Porque a tabela já tinha linhas, e uma coluna `NOT NULL` sem default não teria valor para elas.
</details>

<details>
<summary>Por que a migration 4 pôde fazer <code>DELETE FROM pokemons</code>? Como seria em produção?</summary>

Era ambiente de desenvolvimento, com dados de teste num formato incompatível. Em produção, faria em etapas (*expand and contract*): adicionar as colunas como nullable, migrar os dados e então aplicar `NOT NULL`.
</details>

<details>
<summary>Qual a diferença entre <code>migrate dev</code> e <code>migrate deploy</code>?</summary>

`dev` **cria** migrations a partir do schema (e aplica). `deploy` só **aplica** as que já existem. Nunca uso `dev` em produção.
</details>
