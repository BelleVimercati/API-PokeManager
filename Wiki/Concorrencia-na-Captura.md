# ⚡ Concorrência na Captura

> ⭐ Esta é a parte tecnicamente mais interessante do projeto, e a que mais vale a pena entender de verdade.

## O problema

A regra é simples: **um treinador tem no máximo 6 Pokémons no time.**

A implementação ingênua também parece simples:

```ts
const teamSize = await pokemonRepository.countByTrainerId(trainerId);
if (teamSize >= 6) throw new ConflictError('Time cheio');
await pokemonRepository.create(pokemon);
```

Testo no Postman, capturo 6, a 7ª dá 409. Funciona! ✅

**Só que não.** ❌ Esse código tem um bug que só aparece quando **duas requisições chegam ao mesmo tempo**.

---

## O conceito: Race Condition

Uma **condição de corrida** (*race condition*) acontece quando o resultado depende da **ordem** em que operações concorrentes se intercalam, e alguma ordem produz um resultado errado.

O padrão do bug acima tem nome: **check-then-act** ("checa, depois age"), também chamado de **TOCTOU** (*Time Of Check to Time Of Use*). Entre o momento em que eu **checo** (`COUNT`) e o momento em que eu **ajo** (`INSERT`), o mundo pode mudar.

### O cenário que quebra

O time do Ash tem **5** Pokémons. Duas capturas chegam juntas (dois cliques rápidos, duas abas, um script):

| Tempo | Captura A | Captura B | Time no banco |
|---|---|---|---|
| t1 | `COUNT` → **5** | | 5 |
| t2 | | `COUNT` → **5** | 5 |
| t3 | 5 < 6, ok! | 5 < 6, ok! | 5 |
| t4 | `INSERT` | | 6 |
| t5 | | `INSERT` | **7** 💥 |

As duas leram "5" **antes** de qualquer uma escrever. A regra foi violada.

### "Mas Node.js não é single-thread?"

É, e foi exatamente isso que me confundiu no começo. O JavaScript roda **uma coisa por vez**, mas **cada `await` é um ponto de pausa**. Durante o `await countByTrainerId(...)`, o Node vai atender outra requisição. Então as duas capturas se intercalam nos `await`.

Além disso, o banco é **compartilhado**: se a API rodar em 2 instâncias (2 containers), aí são processos realmente paralelos.

E no caso da captura, a janela entre o `COUNT` e o `INSERT` é **enorme**: no meio existe uma chamada HTTP para a PokéAPI que pode levar centenas de milissegundos.

---

## A solução: transação + lock pessimista

Duas ferramentas do banco resolvem o problema juntas.

### 1. Transação

Uma **transação** agrupa várias operações para que elas aconteçam **"tudo ou nada"** (as propriedades **ACID**: Atomicidade, Consistência, Isolamento, Durabilidade).

Só a transação **não basta**! No nível de isolamento padrão do Postgres (*Read Committed*), duas transações ainda podem ler o mesmo `COUNT = 5` ao mesmo tempo. A transação garante o "tudo ou nada", mas não impede a leitura simultânea.

### 2. `SELECT ... FOR UPDATE` (lock de linha)

`FOR UPDATE` diz ao Postgres: *"estou lendo esta linha porque vou mexer em algo relacionado a ela. Ninguém mais pode travá-la até eu terminar."*

Se outra transação tentar o mesmo `SELECT ... FOR UPDATE` na **mesma linha**, ela **fica esperando** até a primeira dar `COMMIT` ou `ROLLBACK`.

Isso transforma o trecho "contar + inserir" numa **seção crítica**: só uma captura por treinador passa por ela de cada vez.

### O código

[prismaPokemon.repository.ts](../src/infrastructure/database/prisma/prismaPokemon.repository.ts):

```ts
async createIfTeamHasRoom(pokemon: Pokemon, maxTeamSize: number): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    // 🔒 Trava a linha do treinador até o fim da transação
    await tx.$queryRaw`SELECT id FROM trainers WHERE id = ${pokemon.trainerId} FOR UPDATE`;

    const teamSize = await tx.pokemon.count({ where: { trainerId: pokemon.trainerId } });
    if (teamSize >= maxTeamSize) {
      return false;           // não cabe → a transação termina sem inserir
    }

    await tx.pokemon.create({ data: this.toData(pokemon) });
    return true;
  });                          // 🔓 COMMIT libera o lock
}
```

Pontos importantes:

- **`prisma.$transaction(async (tx) => {...})`** é uma *interactive transaction*: tudo que usar `tx` (e **não** `prisma`) roda na mesma transação. Usar `prisma.pokemon.count` em vez de `tx.pokemon.count` aqui dentro seria um bug silencioso: a contagem rodaria **fora** da transação.
- **`$queryRaw`**: o Prisma não tem método para `FOR UPDATE`, então uso SQL direto. A *tagged template* (crases, sem parênteses) **parametriza** o `${pokemon.trainerId}` automaticamente, então não há risco de SQL injection.
- **O lock dura até o fim da transação.** Se a função lançar um erro, o Prisma faz `ROLLBACK` e o lock também é liberado.

### O cenário de antes, agora com lock

| Tempo | Captura A | Captura B | Time |
|---|---|---|---|
| t1 | `BEGIN` + `FOR UPDATE` 🔒 | | 5 |
| t2 | | `BEGIN` + `FOR UPDATE` ⏳ **espera** | 5 |
| t3 | `COUNT` → 5, `INSERT` | ⏳ | 6 |
| t4 | `COMMIT` 🔓 | ⏳ → adquire o lock | 6 |
| t5 | | `COUNT` → **6**, não insere | 6 ✅ |
| t6 | | `COMMIT` → retorna `false` → **409** | 6 ✅ |

Há um diagrama de sequência disso em [Diagramas](Diagramas.md#5-sequência-duas-capturas-simultâneas-o-problema-e-a-solução).

---

## Por que travar a linha do **treinador** e não as dos Pokémons?

Essa foi a parte menos óbvia.

A ideia inicial seria `SELECT * FROM pokemons WHERE trainer_id = 1 FOR UPDATE`. Problema: o `FOR UPDATE` só trava **linhas que existem**. Ele não impede que outra transação **insira uma linha nova** que também casaria com o `WHERE`. Essa "linha fantasma" que aparece se chama **phantom read**. E se o treinador tiver 0 Pokémons, não há nenhuma linha para travar!

A linha do treinador, por outro lado:
- **sempre existe** (o use case já checou);
- é **uma só** por treinador;
- funciona como um **"cadeado do time"**: quem quer mexer no time do Ash precisa pegar o cadeado do Ash.

E capturas de **treinadores diferentes** não se bloqueiam: cada um tem o próprio cadeado. O sistema continua concorrente; só serializa o que precisa.

---

## Então por que o use case ainda faz a checagem antes?

O [CapturePokemonUseCase](../src/application/use-cases/Capture/CapturePokemonUseCase.ts) checa o limite **duas vezes**:

```ts
// Passo 2: checagem rápida (sem lock)
const teamSize = await this.pokemonRepository.countByTrainerId(trainerId);
if (teamSize >= MAX_TEAM_SIZE) throw new ConflictError(...);

// Passo 3: chamada à PokéAPI (lenta, externa)
const details = await this.pokeApiGateway.findByName(pokemonName);

// Passo 4: checagem DE VERDADE (com lock), junto com o INSERT
const added = await this.pokemonRepository.createIfTeamHasRoom(pokemon, MAX_TEAM_SIZE);
if (!added) throw new ConflictError(...);
```

| Checagem | Papel | Pode errar? |
|---|---|---|
| Passo 2 | **Otimização**: se o time já está cheio, nem chama a PokéAPI | Sim, pode dizer "tem vaga" e a vaga sumir depois |
| Passo 4 | **Garantia**: é ela que impede o 7º Pokémon | Não |

Se o passo 2 fosse removido, o sistema continuaria **correto**, só faria chamadas inúteis à PokéAPI para times cheios. Se o passo 4 fosse removido, o sistema ficaria **errado**.

> 💡 Por que não fazer a chamada à PokéAPI **dentro** da transação? Porque o lock ficaria preso durante uma chamada de rede de até 3 segundos. Transações devem ser **curtas**: quanto mais tempo um lock fica preso, mais requisições ficam esperando. Por isso o fluxo é: busca os dados fora, depois trava, conta, insere e solta, rápido.

---

## E no repositório em memória?

```ts
// InMemoryPokemonRepository
// Atômico por natureza: contagem e push rodam sem nenhum await no meio
async createIfTeamHasRoom(pokemon, maxTeamSize) {
  const teamSize = this.items.filter(...).length;
  if (teamSize >= maxTeamSize) return false;
  this.items.push(pokemon);
  return true;
}
```

Aqui não precisa de lock: como **não existe nenhum `await` entre o `filter` e o `push`**, o JavaScript executa esse trecho inteiro sem pausa. Nenhuma outra requisição consegue se intercalar. É a mesma garantia, obtida pelo modelo de execução do JS.

Isso mostra por que a **interface** se chama `createIfTeamHasRoom` e não só `create`: o contrato exige que a operação seja **atômica**, e cada implementação garante isso do seu jeito.

---

## Como foi testado

### Teste unitário

[CapturePokemonUseCase.spec.ts](../tests/unit/CapturePokemonUseCase.spec.ts):

```ts
it('capturas simultâneas nunca passam de 6 no time', async () => {
  const trainer = await createTrainer(trainerRepository);

  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      sut.execute({ trainerId: trainer.id!, pokemonName: 'pikachu' }),
    ),
  );

  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(6);
  expect(results.filter((r) => r.status === 'rejected')).toHaveLength(4);
});
```

- `Promise.allSettled` dispara as 10 de uma vez e espera **todas** terminarem, com sucesso ou erro. (`Promise.all` pararia no primeiro erro.)
- Por causa dos `await` no use case, as 10 passam juntas pelo passo 2 (todas veem `0`) e chegam ao passo 4 intercaladas. **É exatamente o cenário da race condition**, e o `createIfTeamHasRoom` segura.

Há também um teste que **força** o caso "a vaga sumiu entre a checagem e o salvamento", com um spy:

```ts
vi.spyOn(pokemonRepository, 'createIfTeamHasRoom').mockResolvedValue(false);
// → espera ConflictError
```

### Teste manual no banco real

Com a API rodando no Postgres, 10 capturas em paralelo para o mesmo treinador resultaram em **6 × `201`** e **4 × `409`**. O README registra esse resultado.

---

## Alternativas que considerei

| Alternativa | Como funciona | Por que não escolhi |
|---|---|---|
| **Isolamento `SERIALIZABLE`** | O Postgres detecta o conflito e aborta uma das transações | A abortada recebe erro de serialização e precisaria de **retry** na aplicação, o que dá mais código |
| **Coluna `team_size` no treinador + `CHECK (team_size <= 6)`** | `UPDATE trainers SET team_size = team_size + 1` atômico; o banco garante o limite | Dado duplicado (o tamanho do time pode ser calculado) e risco de dessincronizar |
| **Coluna `slot` (1 a 6) + `UNIQUE(trainer_id, slot)`** | O banco impede dois Pokémons no mesmo slot | Precisa calcular o slot livre e lidar com conflito de slot; complica o "soltar" |
| **Advisory lock** (`pg_advisory_xact_lock`) | Lock por um número arbitrário (o id do treinador) | Funciona igual, mas é menos conhecido; o `FOR UPDATE` é mais didático |
| **Lock em memória (mutex no Node)** | Fila por treinador dentro do processo | ❌ Não funciona com 2+ instâncias da API |
| **Lock otimista** (coluna `version`) | Lê a versão, atualiza `WHERE version = x`; se falhar, tenta de novo | Bom para baixa disputa, mas exige retry |

O `SELECT ... FOR UPDATE` é a solução mais **direta**: poucas linhas, nenhuma coluna extra, nenhum retry, e o banco faz o trabalho pesado.

> **Lock pessimista vs. otimista:** o *pessimista* (nosso) assume que vai ter conflito e trava antes. O *otimista* assume que não vai e só verifica no final, tentando de novo se der conflito. O pessimista é melhor quando a disputa é provável e a seção crítica é curta.

---

## O que eu levo disso

1. **Toda regra do tipo "no máximo N" é suspeita de race condition.** Limite de estoque, vagas num evento, saldo bancário: o padrão é o mesmo.
2. **Testar no Postman, um clique por vez, não revela esse bug.** Precisei de um teste com requisições simultâneas.
3. **Uma checagem antes da operação é otimização, não garantia.** A garantia tem que estar **junto** com a escrita, de forma atômica.
4. **Transação sozinha não resolve.** É preciso entender o nível de isolamento ou usar lock explícito.
5. **Transações curtas.** Nada de chamada HTTP dentro de uma transação.

---

## 🧠 Perguntas para me testar

<details>
<summary>Explique o bug do check-then-act com um exemplo.</summary>

Duas capturas leem COUNT = 5 antes de qualquer uma inserir. Ambas acham que há vaga e inserem, e o time fica com 7.
</details>

<details>
<summary>Se o Node é single-thread, como as duas capturas se intercalam?</summary>

Cada `await` devolve o controle ao event loop, que atende outra requisição. Além disso, várias instâncias da API podem acessar o mesmo banco.
</details>

<details>
<summary>Por que uma transação sozinha não resolve?</summary>

No isolamento padrão (Read Committed), duas transações podem ler o mesmo COUNT simultaneamente. É preciso um lock (ou SERIALIZABLE) para serializar.
</details>

<details>
<summary>Por que o lock é na linha do treinador e não nas linhas de pokemons?</summary>

`FOR UPDATE` só trava linhas existentes e não impede inserções novas (phantom). Se o time estiver vazio, não há o que travar. A linha do treinador sempre existe, é única e funciona como cadeado do time.
</details>

<details>
<summary>Por que a chamada à PokéAPI fica fora da transação?</summary>

Para a transação ser curta. Segurar o lock durante uma chamada de rede de até 3s faria outras capturas do mesmo treinador esperarem esse tempo todo.
</details>

<details>
<summary>Por que o repositório em memória não precisa de lock?</summary>

Não há `await` entre a contagem e o `push`, então o JavaScript executa esse trecho sem interrupção.
</details>
