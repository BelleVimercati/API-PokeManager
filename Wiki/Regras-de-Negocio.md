# 🎮 Regras de Negócio

## O conceito

**Regra de negócio** é qualquer regra que existe por causa do **domínio do problema**, e não por causa da tecnologia. "Um treinador tem no máximo 6 Pokémons" é regra de negócio: vem do universo Pokémon e valeria até se o sistema fosse um caderno de papel. Já "o `id` precisa ser UUID" é uma regra **técnica**.

Separar uma da outra ajuda a decidir **onde cada regra mora**:

| Tipo de regra | Onde fica |
|---|---|
| Formato da entrada | Schema Zod (camada HTTP) |
| Regras de negócio | Use cases (camada application) |
| Integridade dos dados | Constraints do banco (`UNIQUE`, FK, `NOT NULL`) |

Algumas regras importantes são garantidas em **mais de uma camada**, de propósito. A tabela da última seção mostra isso.

---

## 👤 Treinadores

### R1. Nome obrigatório
Todo treinador tem nome, com 3 a 100 caracteres (sem contar espaços nas pontas).
- **Zod:** `name` com `.trim().min(3).max(100)`.
- **Use case:** `CreateTrainerUseCase` rejeita nome vazio (garantia mínima, mesmo fora do HTTP).
- **Banco:** `nome VARCHAR(100) NOT NULL`.

### R2. E-mail opcional, mas único
O treinador pode não ter e-mail. Se tiver, nenhum outro treinador pode usar o mesmo.
- **Use case:** `findByEmail` antes de criar ou atualizar → `409`.
- **Banco:** `UNIQUE` em `email` (garante mesmo com cadastros simultâneos).
- **Nota:** a comparação diferencia maiúsculas de minúsculas (`Ash@x.com` ≠ `ash@x.com`).

### R3. Especialidade opcional
Texto livre (ex.: "Elétrico", "Água"). Hoje é apenas informativa: não influencia nenhuma outra regra.

### R4. Atualização parcial
No `PUT`, só os campos enviados mudam. Pelo menos um campo precisa ser enviado.
- **Nota:** por causa do `data.email ?? existingTrainer.email`, **não é possível remover** o e-mail ou a especialidade (voltar para `null`) depois de definidos. Mandar `null` é recusado pelo Zod, e omitir mantém o valor. Se isso for necessário um dia, precisa de tratamento explícito.

### R5. Atualizar com o próprio e-mail não é conflito
O use case só verifica duplicidade se o e-mail **mudou**, e ignora se o "dono" encontrado é o próprio treinador.

---

## 📖 Pokédex

### R6. A PokéAPI é a fonte da verdade sobre espécies
O sistema não mantém catálogo. Toda consulta de espécie vai à PokéAPI. Veja [Modelo de Dados](Modelo-de-Dados.md#a-decisão-principal-o-banco-não-é-uma-pokédex).

### R7. Nomes de Pokémon são normalizados
`" Pikachu "` → `"pikachu"`. A busca não diferencia maiúsculas e ignora espaços nas pontas (Zod `.trim().toLowerCase()` + o gateway repete por segurança).

### R8. Consultar a Pokédex não exige treinador
Qualquer um pode buscar. Não grava nada.

---

## 🎒 Captura

### R9. ⭐ Máximo de 6 Pokémons por time
A regra central do projeto.
- **Constante:** `MAX_TEAM_SIZE = 6`, exportada do [CapturePokemonUseCase](../src/application/use-cases/Capture/CapturePokemonUseCase.ts). Os testes a importam em vez de repetir o número 6, então se a regra mudar, os testes acompanham.
- **Checagem rápida** no use case, antes da PokéAPI → `409`.
- **Garantia atômica** no repositório (`createIfTeamHasRoom` com `SELECT ... FOR UPDATE`) → `409`.
- **O limite é por treinador:** o time cheio do Ash não impede a Misty de capturar (há um teste para isso).
- Explicação completa em [Concorrência na Captura](Concorrencia-na-Captura.md).

### R10. Só treinadores existentes capturam
Checado **antes** de qualquer outra coisa → `404 Treinador não encontrado`. Há um teste garantindo que, nesse caso, a PokéAPI **nem é chamada**.

### R11. Só Pokémons existentes na PokéAPI podem ser capturados
`findByName` retornou `null` → `404 Pokémon não encontrado`, e nada é salvo.

### R12. O mesmo Pokémon pode ser capturado várias vezes
Ash pode ter 6 Pikachus. Cada captura é uma linha com seu próprio `id` (UUID). Há um teste específico ("permite capturar o mesmo Pokémon mais de uma vez").

> Isso foi uma **decisão**, não um esquecimento. No jogo, é possível ter vários do mesmo Pokémon. Se a regra mudasse para "sem repetidos", o lugar certo seria o use case, mais um `UNIQUE(trainer_id, pokedex_id)` no banco.

### R13. Todo Pokémon capturado começa no nível 1
`level: 1` fixo no use case. O banco também tem `DEFAULT 1`.

### R14. Os dados são um retrato do momento da captura
Tipos, stats e imagem são **copiados** da PokéAPI e não mudam depois. Ver o time não depende da PokéAPI estar no ar.

### R15. Data da captura registrada
`capturedAt = new Date()` no use case. O time é listado em ordem de captura (mais antigo primeiro).

---

## 🕊️ Soltar

### R16. Soltar libera a vaga
Remover um Pokémon do time diminui a contagem, e uma nova captura volta a ser possível (testado).

### R17. Um treinador só solta os próprios Pokémons
Se o Pokémon existe mas pertence a **outro** treinador, a resposta é **igual** à de inexistente: `404 Pokémon não encontrado no time deste treinador`.

> 🔐 Responder `403` revelaria que aquele UUID existe. Com `404`, um treinador não consegue nem **descobrir** os Pokémons dos outros. Testado em "não permite soltar o Pokémon de outro treinador".

> ⚠️ Hoje não existe autenticação: qualquer pessoa pode chamar `DELETE /trainers/1/team/...` fingindo ser o treinador 1. A R17 protege contra **erro** (id trocado), mas não contra **má-fé**. Isso fica para quando houver login ([Roadmap](Roadmap.md)).

---

## Onde cada regra é garantida

| Regra | Zod | Use case | Banco |
|---|:-:|:-:|:-:|
| R1 Nome obrigatório | ✅ | ✅ | ✅ `NOT NULL` |
| R2 E-mail único | (formato) | ✅ | ✅ `UNIQUE` |
| R9 Máx. 6 por time | | ✅ (rápida) | ✅ (transação + lock) |
| R10 Treinador existe | | ✅ | ✅ FK |
| R17 Só solta os próprios | | ✅ | |
| `pokemonId` é UUID | ✅ | | ✅ `@db.Uuid` |

O padrão que aparece: **regras críticas têm uma checagem amigável no use case e uma garantia final no banco.** A do use case dá uma boa mensagem no caso comum; a do banco resiste a concorrência e a bugs.

---

## 🧠 Perguntas para me testar

<details>
<summary>Onde deveria entrar uma regra nova como "não pode ter Pokémons repetidos no time"?</summary>

No `CapturePokemonUseCase`, verificando o `pokedexId`. Para resistir a concorrência, também um `UNIQUE(trainer_id, pokedex_id)` no banco.
</details>

<details>
<summary>Por que o teste importa <code>MAX_TEAM_SIZE</code> em vez de usar 6?</summary>

Para que o teste acompanhe automaticamente se a regra mudar. Assim existe uma única fonte da verdade.
</details>

<details>
<summary>A R17 protege contra um usuário mal-intencionado?</summary>

Não totalmente. Sem autenticação, ele pode informar o `trainerId` do dono. A regra evita erros e enumeração, mas segurança real exige saber **quem** está chamando.
</details>
