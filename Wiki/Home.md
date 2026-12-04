# 📘 Wiki do PokéManager API

Bem-vinda à wiki do PokéManager! Este é o meu caderno de revisão do projeto.

O README responde **"o que o projeto faz e como rodar"**. Esta wiki responde **"por que ele foi feito assim"**. Cada página explica um conceito que apliquei, o motivo de ter usado esse conceito *neste* projeto e onde ele aparece no código. No fim de cada página há perguntas para eu me testar quando voltar aqui daqui a alguns meses.

---

## 🎯 O que é o projeto (em 30 segundos)

O PokéManager é uma **API REST** em Node.js + TypeScript em que:

1. **Treinadores** se cadastram (nome, e-mail, especialidade);
2. consultam a **Pokédex**, que na verdade é a [PokéAPI](https://pokeapi.co/) oficial;
3. **capturam** Pokémons e montam um **time de até 6**;
4. podem **soltar** um Pokémon para liberar vaga.

O banco (PostgreSQL) **não guarda um catálogo de Pokémons**. Ele guarda só os treinadores e as capturas. Os dados de cada Pokémon (tipos, imagem, stats) vêm da PokéAPI no momento da captura.

O projeto foi construído aula a aula na disciplina de desenvolvimento de APIs da **UFF**. Cada aula virou uma branch (`aula8/...`, `aula9/...`) e um PR. A história completa está no [Changelog](Changelog.md).

---

## 🗺️ Mapa da wiki

### 🏠 Começando
| Página | Para que serve |
|---|---|
| [Guia de Instalação](Guia-de-Instalacao.md) | Rodar o projeto do zero, local ou com Docker, entendendo cada comando |
| [Problemas Comuns](Problemas-Comuns.md) | Erros que já encontrei (ou que são fáceis de encontrar) e como resolver |

### 🏗️ Arquitetura
| Página | Para que serve |
|---|---|
| [Clean Architecture](Clean-Architecture.md) | As 4 camadas do projeto e a regra de dependência |
| [Injeção de Dependências e Factories](Injecao-de-Dependencias-e-Factories.md) | Como as peças são montadas na camada `main` |
| [Gateways e Repositórios](Gateways-e-Repositorios.md) | A diferença entre falar com o banco e falar com um serviço externo |
| [Diagramas](Diagramas.md) | Todos os diagramas (camadas, sequência, ER) em um lugar só |

### 🗄️ Banco de dados
| Página | Para que serve |
|---|---|
| [Modelo de Dados](Modelo-de-Dados.md) | As tabelas, os relacionamentos e o `schema.prisma` explicados |
| [Histórico das Migrations](Historico-das-Migrations.md) | Como o banco evoluiu e o que aprendi com cada mudança |
| [Concorrência na Captura](Concorrencia-na-Captura.md) | ⭐ Race condition, transação e `SELECT ... FOR UPDATE` |

### 🌐 API
| Página | Para que serve |
|---|---|
| [Referência dos Endpoints](Referencia-dos-Endpoints.md) | Cada rota com regras, exemplos e erros possíveis |
| [Validação com Zod](Validacao-com-Zod.md) | Validação na borda com schemas e middleware |
| [Tratamento de Erros](Tratamento-de-Erros.md) | Hierarquia de erros e o `errorHandler` global |
| [Integração com a PokéAPI](Integracao-com-a-PokeAPI.md) | Axios, timeout, camada anti-corrupção e modo offline |

### 🎮 Domínio
| Página | Para que serve |
|---|---|
| [Regras de Negócio](Regras-de-Negocio.md) | Todas as regras do sistema e onde cada uma é garantida |
| [Glossário](Glossario.md) | Termos do domínio Pokémon e termos técnicos |

### 🧪 Qualidade
| Página | Para que serve |
|---|---|
| [Testes](Testes.md) | Estratégia de testes, fakes, spies e como escrever um teste novo |
| [Padrões de Código](Padroes-de-Codigo.md) | ESLint, Prettier, aliases, commits e branches |

### 📅 Projeto
| Página | Para que serve |
|---|---|
| [Decisões Técnicas (ADRs)](Decisoes-Tecnicas.md) | O "porquê" de cada escolha importante |
| [Roadmap](Roadmap.md) | O que falta fazer e ideias de melhoria |
| [Changelog](Changelog.md) | A evolução do projeto aula por aula |

---

## 🧭 Se eu só tiver 10 minutos para revisar

1. [Clean Architecture](Clean-Architecture.md): é a base de tudo.
2. [Concorrência na Captura](Concorrencia-na-Captura.md): é a parte mais difícil e mais interessante.
3. [Tratamento de Erros](Tratamento-de-Erros.md): mostra como as camadas conversam quando algo dá errado.

---

> 📝 **Sobre os links:** as páginas usam links relativos `.md`, que funcionam navegando pela pasta `Wiki/` no GitHub ou no VS Code. Se eu copiar os arquivos para a aba *Wiki* do GitHub, o `_Sidebar.md` vira o menu lateral automaticamente, e talvez seja preciso tirar o `.md` dos links.
