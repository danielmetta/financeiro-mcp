# FinanceiroMCP — design (rev. 2)

Data: 2026-12-04 · Status: **aprovada** (3 revisões; aval do usuário "depois da revisão pode aprovar") · Repositório: https://github.com/danielmetta/financeiro-mcp · Pacote npm: `financeiroplus-mcp` (nome livre em 2026-12-04)

## Objetivo

Um servidor MCP (stdio) para o Claude Code ler e alterar os dados financeiros de um usuário do Financeiro Plus: lançamentos (pagamentos e recebimentos), transferências, extrato, compras no cartão, plano de contas, centros de custo, receitas e contas bancárias.

A autenticação usa o **token de integração** que o usuário gera na tela "Tokens de Integração" do Web, com escopo `financeiro:leitura` ("Somente leitura") ou `financeiro:escrita` ("Leitura e escrita"). Não há senha na configuração. A API que aceita esses escopos está em produção desde 2026-12-04 (FinanceiroAPI PR #11, spec `FinanceiroAPI/docs/superpowers/specs/2026-12-04-tokens-escopos-mcp-design.md`).

## Decisões (do usuário)

1. TypeScript com `@modelcontextprotocol/sdk`, transporte stdio.
2. **Uma tool por operação** (38 tools), com nomes claros.
3. **Só produção.** A URL do gateway e a `x-api-key` ficam fixas no código. A chave é a mesma que já está no bundle público do Web, então não é segredo. Só o token vem da configuração.
4. Proteção de escrita: anotações `readOnlyHint` e `destructiveHint`, mais a permissão por tool do Claude Code. Não há parâmetro `confirmar`. Um token "Somente leitura" bloqueia toda escrita na API.
5. **Só IDs** nas tools de escrita. O Claude descobre os IDs com as tools de consulta (`listagem`, `*_listar`). O MCP não resolve nomes.
6. Distribuição pelo **npm público**: `claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- npx -y financeiroplus-mcp`.

## Fora do escopo

HML ou troca de ambiente, resolução de nomes, resumos calculados no MCP, mais de uma conta por instalação, e as rotas que o token não alcança: dividir, envio a amigo, NF-e, WhatsApp, reconhecimento de comprovante, dashboard, configuração, usuário, alertas, suporte e a escrita do cadastro de cartão. Essas rotas não têm `allowIntegrationKey`, e o gateway não repassa o `x-integration-key` para elas, então a API recebe a chamada sem credencial e responde **401** (visto no smoke de HML: `GET /configuracao`, `PUT /usuario`, `POST /lancamento/dividir`). O 403 "Rota disponível apenas para usuários autenticados" só aparece chamando o backend direto, sem passar pelo gateway.

Também ficam de fora, de propósito:

- `POST /cartaoCredito/pesquisar`: o `GET /cartaoCredito` (`cartao_listar`) já devolve todos os cartões do usuário, ativos e inativos, com o plano de contas.
- `GET /cartaoCreditoLancamento/{cartaoCreditoId}/{lancamentoId}`: junta as compras do cartão e dos **cartões adicionais** (filhos) num lançamento de fatura, com nome e BIN do cartão e `TotaisPorCartao`. O `cartao_compra_listar` com `lancamentoId` já devolve as compras daquela fatura (de todos os cartões, porque filtra só pelo `LancamentoId`), sem nome/BIN e sem os totais por cartão. Isso basta ao Claude.

## Arquitetura

```
src/
├── index.ts          # shebang; lê FINANCEIRO_TOKEN, valida o formato, createServer(token), conecta StdioServerTransport
├── server.ts         # createServer(token): McpServer com as 38 tools; sem I/O, sem process.env
├── api.ts            # cliente HTTP (fetch nativo): request(method, path, { body?, query? }) → JSON; traduz erros
└── tools/
    ├── lancamentos.ts  # lancamento_*, transferencia_criar, extrato
    ├── cartao.ts       # cartao_listar/_obter, cartao_compra_*
    ├── cadastros.ts    # plano_conta_*, centro_custo_*, receita_*, conta_bancaria_* (uma fábrica para os 4 recursos)
    └── listagem.ts     # listagem
```

### `api.ts`

- Constantes:
  - `BASE_URL = 'https://gateway.financeiroplus.com.br/financeiro'` (sem barra final; `financeiro` é o **base path** do domínio customizado, mapeado para o stage `prod` da API `fw17koz22l`). Os caminhos das tools começam com `/`.
  - `API_KEY`: a `x-api-key` de produção. **O `.env` do FinanceiroWeb aponta para HML** (`financeiro-hml/`), não serve. Pegar a chave nas env vars de produção da Vercel do FinanceiroWeb (`vercel env pull --environment=production <arquivo temporário fora do repo>`, ler `VITE_API_KEY` e apagar o arquivo) ou no bundle publicado do Web. O valor não entra nesta spec.
- `request(method, path, { body, query })`: `query` vira `URLSearchParams` (usado por `listagem` e `cartao_compra_excluir`).
- Cada chamada envia `x-api-key`, `x-integration-key` (o token, recebido por argumento) e `Content-Type: application/json`. Timeout de 30 s com `AbortSignal.timeout`.
- Lê o corpo como texto e faz `JSON.parse` só se não vier vazio. Corpo vazio não quebra.
- **Mensagem de erro**, extraída sempre nesta ordem: `mensagem` → `erro` se for string (o 400 manda `erro: true`, booleano) → `message` (respostas do próprio API Gateway, como 403 `Forbidden` sem `x-api-key` e 429 `Too Many Requests`) → texto bruto truncado em 300 caracteres.
- Tradução: lança `ApiError` (com `status` e a mensagem; **nunca** guarda headers, para o token não vazar em log ou erro), e a tool devolve `{ isError: true, content: [{ type: 'text', text }] }`.

  | Situação | Texto devolvido |
  |---|---|
  | 401 | "Token inválido, revogado ou expirado. Gere outro na tela Tokens de Integração do Financeiro Plus." |
  | 403 com `erro: 'Escopo insuficiente'` | "Este token é somente leitura. Gere um token de Leitura e escrita para alterar dados." |
  | outro 403 | a mensagem extraída |
  | 400 | a mensagem extraída, sem alteração, por exemplo "Plano de Conta não encontrado!" |
  | 429 | a mensagem extraída (da API: "Muitas requisições. Tente novamente em N minutos.") |
  | 500 | `Erro 500 da API: <mensagem> (código <codigo>)`, com o `codigo` só se vier |
  | outros status | `Erro <status> da API: <mensagem>` |
  | 200 com corpo vazio | "Registro não encontrado". Os `select` de cartão, compra no cartão e cadastros fazem `response.json(undefined)` quando o ID não existe |
  | rede ou timeout | "Não foi possível falar com a API do Financeiro Plus: <motivo>" |

### `server.ts` e `index.ts`

- `server.ts` exporta `createServer(token: string): McpServer`. Cria a API com o token e registra as tools. Não lê ambiente nem escreve em stream, então os testes o usam direto.
- `index.ts` começa com `#!/usr/bin/env node`. Lê `FINANCEIRO_TOKEN` e valida `^fin_[0-9a-f]{64}$` (formato gerado em `fp-api-autenticacao/src/services/IntegracaoTokenService.ts`: `'fin_' + randomBytes(32).toString('hex')`). Se faltar ou for inválido, escreve no **stderr** "Defina FINANCEIRO_TOKEN com um token gerado na tela Tokens de Integração do Financeiro Plus" e sai com código 1. Senão, `createServer(token).connect(new StdioServerTransport())`.
- **Nenhum `console.log` em todo o código**: o stdout é o canal do protocolo. Só `console.error`.

### Convenções das tools

- **Registro:** `server.registerTool(nome, { description, inputSchema, annotations }, handler)`, com `inputSchema` como **raw shape** do Zod (objeto de campos, não `z.object`). Sem `.refine` nem regras entre campos no schema; a API valida as dela. A única regra entre campos do MCP (as duas datas juntas, abaixo) fica no handler, que devolve `isError` sem chamar a API.
- **Retorno:** o JSON da API como texto compacto (`JSON.stringify(data)`), sem remodelar. A paginação vem como a API devolve (`TotalRegistros`, `TotalPaginas`, `Registros`).
- **Validação:** cada tool segue as regras do schema da API correspondente (mesmo nome de campo, IDs inteiros ≥ 1, data `YYYY-MM-DD`, limites de texto), **mais estas exceções**:
  1. A `View_Lancamento`, que o `pesquisar` usa, faz `INNER JOIN` com `ContaBancaria` e `PlanoConta`. Lançamento sem conta **ou** sem plano some do `lancamento_listar`. Por isso:
     - `contaBancariaId` e `planoContaId` são obrigatórios em `lancamento_criar`;
     - em `transferencia_criar`, as contas e os planos de origem e de destino são obrigatórios;
     - em `lancamento_atualizar`, `contaBancariaId` e `planoContaId` são opcionais, mas não aceitam `null`.
  2. `valor` > 0 é obrigatório em `lancamento_criar` e `transferencia_criar` (positivo se vier em `lancamento_atualizar`). `descricao` é obrigatória em `lancamento_criar`.
  3. `lancamento_listar` e `extrato` exigem `vencimentoDe` e `vencimentoAte` juntos, ou nenhum dos dois. A API troca **as duas** pelo mês corrente quando falta uma, sem avisar.
  4. Nos `_atualizar`, campo opcional omitido mantém o valor gravado (o knex descarta `undefined` no `update`). `null` limpa, onde a API aceita `null`, salvo as exceções acima.
- **Descrições:** em português, uma ou duas linhas. Dizem o que a tool faz e de onde vêm os IDs, por exemplo "IDs de tipo e status: use `listagem` com `action=lancamentotipo`/`lancamentostatus`". Descrições específicas:
  - `lancamento_baixar`: "**Alterna** o status entre Pago e Não Pago (não é idempotente: chamar duas vezes desfaz). Confira o status com `lancamento_obter` antes. Para marcar como pago sem esse risco, use `lancamento_atualizar` com `lancamentoStatusId: 2`."
  - `lancamento_atualizar`: "Exige `lancamentoId`, `lancamentoTipoId`, `lancamentoStatusId` e `dataVencimento` (o `updateSchema` da API pede o tipo, embora não o grave). Campo omitido mantém o valor. Em lançamento de fatura de cartão, a API só altera conta, status, plano e data, e a data tem de ficar no mesmo mês."
  - `_atualizar` dos cadastros: "Exige o ID, todos os campos obrigatórios do cadastro e `ativo`." No `plano_conta_atualizar` são só `nome` e `ativo`: o pai não muda.
  - `lancamento_listar` e `extrato`: "Período de até 120 dias. Informe as duas datas ou nenhuma (sem datas: mês corrente)."
  - `lancamento_criar`: "`valor` é o de **cada parcela**: com `quantidadeParcelas` > 1, a API grava o mesmo valor em todas."
  - `lancamento_excluir`: "Para lançamentos de fatura de cartão, use `cartao_compra_excluir`." O `DELETE /lancamento` não trata fatura: a FK `CartaoCreditoLancamento → Lancamento` é `NO ACTION`, então excluir uma fatura com compras dá **500** "Erro interno".
  - `cartao_compra_criar`: "`valor` é o **total** da compra; a API divide por `quantidadeParcelas`."
  - `cartao_compra_atualizar`: "Altera só esta parcela; `valor` é o da parcela. Só edita a parcela 1 de compras parceladas." O handler faz antes `GET /cartaoCreditoLancamento/{id}` e, se `ParcelaAtual > 1`, devolve `isError` "Esta é a parcela N de uma compra parcelada; por segurança o MCP só edita a parcela 1 (ou edite pelo Web)" sem chamar o `PUT` (ver "Riscos e pendências"). Se o `GET` vier vazio, vale "Registro não encontrado".
  - `cartao_compra_excluir`: explica o `escopo` (`unica`: só esta parcela; `seguintes`: esta e as próximas da compra; `todas`: a compra inteira).
- **Anotações explícitas em toda tool.** O padrão do SDK é `destructiveHint: true` (e `openWorldHint: true`), então nada fica implícito:
  - leitura: `{ readOnlyHint: true, openWorldHint: false }`;
  - escrita: `{ readOnlyHint: false, destructiveHint: false, openWorldHint: false }`, e `lancamento_baixar` também com `idempotentHint: false`;
  - `_excluir`: `{ readOnlyHint: false, destructiveHint: true, openWorldHint: false }`.
- **Fábrica dos cadastros:** `registrarCadastro(server, api, { recurso, prefixo, campoId, insertShape, updateShape, pesquisaShape })`, por exemplo `{ recurso: 'centroCusto', prefixo: 'centro_custo', campoId: 'centroCustoId', ... }`. Os schemas diferem por recurso (ver "Campos por tool").

### Dependências e build

- `@modelcontextprotocol/sdk@^1.32` (linha 1.x; 1.32.2 em 2026-12-04, peer `zod ^3.25 || ^4.0`) e `zod@^4`, importado de `'zod'`. A v2 (`@modelcontextprotocol/server`) fica para depois.
- Imports: `@modelcontextprotocol/sdk/server/mcp.js` (`McpServer`), `@modelcontextprotocol/sdk/server/stdio.js` (`StdioServerTransport`) e, nos testes, `@modelcontextprotocol/sdk/client/index.js` (`Client`) e `@modelcontextprotocol/sdk/inMemory.js` (`InMemoryTransport`).
- Dev: `typescript`, `@types/node` e `vitest@^4`. Para desenvolver, Node ≥ 20.19: o Vitest 4 puxa o Vite (`^6 || ^7 || ^8`; hoje instala o 8), que exige `^20.19.0 || >=22.12.0`. O `engines` do pacote publicado segue `>=20`.
- `tsconfig`: `module` e `moduleResolution` `NodeNext`, `target` ES2022, `outDir` `dist`, `strict`.
- Node `>=20`.

## Tools

Legenda: 🔍 leitura · ⚠️ `destructiveHint: true` · sem marca: escrita não destrutiva. Anotações exatas em "Convenções das tools".

A fonte da verdade dos campos são os services da FinanceiroAPI em `origin/main`: `fp-api-lancamento/src/services/LancamentoService.ts`, `ExtratoService.ts`, `CartaoCreditoLancamentoService.ts` e os services de `fp-api-cadastro/src/services/`. Os campos exatos estão em "Campos por tool".

### Lançamentos (fp-api-lancamento)

| Tool | Rota | Notas |
|---|---|---|
| `lancamento_listar` 🔍 | `POST /lancamento/pesquisar` | até 120 dias; datas juntas |
| `lancamento_obter` 🔍 | `GET /lancamento/{lancamentoId}` | inexistente: 400 "Lançamento não encontrado!" |
| `lancamento_criar` | `POST /lancamento` | conta, plano, descrição e valor > 0 obrigatórios no MCP |
| `lancamento_atualizar` | `PUT /lancamento` | ver descrição acima |
| `lancamento_baixar` | `GET /lancamento/baixar/{lancamentoId}` | **alterna** Pago ↔ Não Pago (`LancamentoStatusId == 1 ? 2 : 1`); `idempotentHint: false` |
| `lancamento_excluir` ⚠️ | `DELETE /lancamento/{lancamentoId}` | |
| `transferencia_criar` | `POST /lancamento/transferencia` | contas e planos de origem e destino obrigatórios no MCP; valor > 0 |
| `extrato` 🔍 | `POST /lancamento/extrato` | até 120 dias; datas juntas |

### Cartão (cadastro: leitura; lançamento: compras)

| Tool | Rota |
|---|---|
| `cartao_listar` 🔍 | `GET /cartaoCredito` |
| `cartao_obter` 🔍 | `GET /cartaoCredito/{cartaoCreditoId}` |
| `cartao_compra_listar` 🔍 | `POST /cartaoCreditoLancamento/pesquisar` |
| `cartao_compra_obter` 🔍 | `GET /cartaoCreditoLancamento/{cartaoCreditoLancamentoId}` |
| `cartao_compra_criar` | `POST /cartaoCreditoLancamento` |
| `cartao_compra_atualizar` | `PUT /cartaoCreditoLancamento` |
| `cartao_compra_vincular_fatura` | `PUT /cartaoCreditoLancamento/vincularFatura` |
| `cartao_compra_excluir` ⚠️ | `DELETE /cartaoCreditoLancamento/{cartaoCreditoLancamentoId}?escopo=` |

`escopo` do `cartao_compra_excluir`: o service lê `request.query.escopo` (`unica` por padrão; `seguintes`; qualquer outro valor apaga todas as parcelas, e o MCP expõe só `todas`). O MCP sempre envia o `escopo`. Conferido em 2026-12-04 (só leitura): o stage `prod` da API `fw17koz22l` já mapeia `method.request.querystring.escopo` → `integration.request.querystring.escopo` nesse DELETE.

### Cadastros (fp-api-cadastro): `plano_conta`, `centro_custo`, `receita`, `conta_bancaria`

| Sufixo | Rota |
|---|---|
| `_listar` 🔍 | `POST /<recurso>/pesquisar` |
| `_obter` 🔍 | `GET /<recurso>/{id}` |
| `_criar` | `POST /<recurso>` |
| `_atualizar` | `PUT /<recurso>` |
| `_excluir` ⚠️ | `DELETE /<recurso>/{id}` |

Há uma tool a mais: `plano_conta_listar_principais` 🔍 → `GET /planoConta/listar/principal`.

Recursos da API: `planoConta`, `centroCusto`, `receita`, `contaBancaria`.

### Referência

`listagem` 🔍 → `GET /listagem?action=<action>&ativo=1`, com `action` ∈ `lancamentotipo`, `lancamentostatus`, `parcela`, `pessoatipo`, `contabancaria`, `centrocusto`, `receita` (enum no schema). O gateway mapeia `action` e `ativo`.

**Total:** 8 + 8 + 21 + 1 = **38 tools**.

## Campos por tool

Tirado dos schemas Zod e dos `request.body`/`params`/`query` dos services em `origin/main`. Tipos: **id** = inteiro ≥ 1; **data** = string `YYYY-MM-DD`; **pág.** = `paginaAtual` (inteiro ≥ 1, padrão 1) e `itensPorPagina` (inteiro 1–200, padrão 48), ambos opcionais. "Sim\*" = obrigatório só no MCP (exceção). Path = vai na URL.

### Lançamentos

**`lancamento_listar`** (body)

| Campo | Tipo | Obrig. |
|---|---|---|
| `vencimentoDe`, `vencimentoAte` | data | não, mas juntos\* |
| `lancamentoTipoId`, `lancamentoStatusId` | id | não |
| `contaBancariaId`, `planoContaId`, `centroCustoId`, `receitaId` | id | não |
| `apenasCartao` | boolean | não |
| pág. | | não |

**`lancamento_obter`**, **`lancamento_baixar`**, **`lancamento_excluir`**: `lancamentoId` id, sim (path).

**`lancamento_criar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `lancamentoTipoId`, `lancamentoStatusId` | id | sim |
| `contaBancariaId`, `planoContaId` | id | sim\* |
| `descricao` | string 1–150 | sim\* |
| `valor` | number > 0, valor de **cada parcela** | sim\* |
| `dataVencimento` | data | sim |
| `centroCustoId`, `receitaId` | id | não |
| `parcelaId` | id | não (a API exige se `quantidadeParcelas` > 1) |
| `quantidadeParcelas` | inteiro ≥ 1 | não (API: 1) |
| `observacao` | string ≤ 500 | não |

`cartaoCreditoId` não é exposto: compras no cartão vão pelo `cartao_compra_criar`.

**`lancamento_atualizar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `lancamentoId`, `lancamentoTipoId`, `lancamentoStatusId` | id | sim |
| `dataVencimento` | data | sim |
| `contaBancariaId`, `planoContaId` | id (sem `null`) | não |
| `descricao` | string 1–150 (sem `null`) | não |
| `valor` | number > 0 (sem `null`) | não |
| `centroCustoId`, `receitaId` | id ou `null` | não |
| `observacao` | string ≤ 500 ou `null` | não |

**`transferencia_criar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `dataTransferencia` | data | sim |
| `valor` | number > 0 | sim |
| `lancamentoStatusIdOrigem`, `lancamentoStatusIdDestino` | id | sim |
| `contaBancariaIdOrigem`, `contaBancariaIdDestino` | id (diferentes; a API confere) | sim\* |
| `planoContaIdOrigem`, `planoContaIdDestino` | id | sim\* |
| `descricao` | string ≤ 150 | não |

**`extrato`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `contaBancariaId` | id | não (sem ele: todas as contas) |
| `vencimentoDe`, `vencimentoAte` | data | não, mas juntos\* |

### Cartão

**`cartao_listar`**, **`plano_conta_listar_principais`**: sem campos.

**`cartao_obter`**: `cartaoCreditoId` id, sim (path).

**`cartao_compra_listar`** (body)

| Campo | Tipo | Obrig. |
|---|---|---|
| `cartaoCreditoId` | id | não |
| `lancamentoId` | id (lançamento da fatura) | não |
| pág. | | não |

**`cartao_compra_obter`**: `cartaoCreditoLancamentoId` id, sim (path).

**`cartao_compra_criar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `cartaoCreditoId` | id | sim |
| `descricao` | string 3–150 | sim |
| `valor` | number, **total** da compra (a API divide pelas parcelas) | sim |
| `dataCompra` | data | sim |
| `quantidadeParcelas` | inteiro ≥ 1 | sim |

**`cartao_compra_atualizar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `cartaoCreditoLancamentoId` | id (só parcela 1; ver descrição) | sim |
| `descricao` | string 3–150 | sim |
| `valor` | number, valor **desta parcela** | sim |
| `dataCompra` | data | sim |

**`cartao_compra_vincular_fatura`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `cartaoCreditoLancamentoId` | id | sim |
| `direcao` | enum `proxima` \| `anterior` | sim |
| `escopo` | enum `unica` \| `seguintes` | não (padrão `unica`) |

**`cartao_compra_excluir`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `cartaoCreditoLancamentoId` | id (path) | sim |
| `escopo` | enum `unica` \| `seguintes` \| `todas` (query) | não (padrão `unica`) |

### Cadastros

`_obter` e `_excluir` de cada recurso: só o ID, sim (path): `planoContaId`, `centroCustoId`, `receitaId`, `contaBancariaId`.

**`plano_conta_listar`**: `codigo` string, `nome` string, `ativo` boolean, pág.; todos opcionais.

**`plano_conta_criar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `nome` | string ≥ 3 | sim |
| `planoContaPaiId` | id | não (sem pai: plano principal) |

**`plano_conta_atualizar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `planoContaId` | id | sim |
| `nome` | string ≥ 3 | sim |
| `ativo` | boolean | sim |

**`centro_custo_listar`** e **`receita_listar`**: `nome` string, `email` string, `pessoaTipoId` inteiro 1–2 (1 = Pessoa Física, 2 = Pessoa Jurídica), `ativo` boolean, pág.; todos opcionais.

**`centro_custo_criar`** e **`receita_criar`** (mesmo schema)

| Campo | Tipo | Obrig. |
|---|---|---|
| `pessoaTipoId` | inteiro 1–2 (1 = Pessoa Física, 2 = Pessoa Jurídica) | sim |
| `nome` | string ≥ 3 | sim |
| `documento` | string (a API valida CPF/CNPJ pelo tipo) | não |
| `email` | e-mail ou `''` | não |
| `telefone` | string ≥ 10 | não |
| `descricao` | string ≤ 300 | não |

**`centro_custo_atualizar`** e **`receita_atualizar`**: os campos do criar, com a mesma obrigatoriedade (opcionais aceitam `null`), mais `centroCustoId` / `receitaId` id sim e `ativo` boolean sim.

**`conta_bancaria_listar`**: `nome` string, `agencia` string, `ativo` boolean, pág.; todos opcionais.

**`conta_bancaria_criar`**

| Campo | Tipo | Obrig. |
|---|---|---|
| `nome` | string 3–100 | sim |
| `agencia` | string 1–20 | sim |
| `conta` | string 1–20 | sim |
| `descricao` | string ≤ 500 | não |

**`conta_bancaria_atualizar`**: os campos do criar (`descricao` aceita `null`), mais `contaBancariaId` id sim e `ativo` boolean sim.

### Referência

**`listagem`**: `action` enum (lista acima), sim (query). `ativo=1` vai fixo.

## Testes (Vitest)

Vitest roda ESM e TypeScript sem configuração extra. O `fetch` é simulado com `vi.spyOn(globalThis, 'fetch')`.

1. **`api.ts`**
   - monta `BASE_URL + path` (com querystring quando há `query`) e manda os três headers, com o token vindo do argumento e não de variável global;
   - traduz cada linha da tabela de erros: 401, 403 de escopo, outro 403 com `erro`, 403 do gateway com `message`, 400, 429, 500 com `codigo`, status desconhecido com texto bruto truncado, **200 com corpo vazio** ("Registro não encontrado"), corpo vazio num erro, rede e timeout;
   - o `ApiError` não contém o token.
2. **Tools, por tabela**
   - para cada tool, uma entrada válida chama o método, o caminho, a query e o corpo esperados, e devolve o JSON compacto como texto;
   - para as de escrita, uma entrada inválida (ID faltando ou negativo) é rejeitada sem chamar `fetch`.
3. **Exceções de obrigatoriedade:**
   - `lancamento_criar` recusa entrada sem `contaBancariaId`, sem `planoContaId`, sem `descricao` ou com `valor` ≤ 0;
   - `transferencia_criar` recusa entrada sem qualquer uma das contas ou dos planos de origem e destino, ou com `valor` ≤ 0;
   - `lancamento_atualizar` recusa `contaBancariaId: null` e `planoContaId: null`;
   - `lancamento_listar` e `extrato` com uma só data devolvem `isError` sem chamar `fetch`;
   - `cartao_compra_atualizar` com o `GET` devolvendo `ParcelaAtual: 2` devolve `isError` e não chama o `PUT`; com `ParcelaAtual: 1`, chama.
4. **Servidor:** `createServer('fin_' + '0'.repeat(64))` ligado a um `Client` por `InMemoryTransport.createLinkedPair()`. O `listTools` devolve as 38 tools, e as anotações de cada uma batem com o valor exato esperado (tabela nome → anotações).
5. **Processo:** com o build feito pelo `pretest`, `spawn(process.execPath, ['dist/index.js'])` sem `FINANCEIRO_TOKEN` (e outro com token mal formado) sai com código 1, stdout vazio e a mensagem no stderr.
6. **Sem `console.log`:** um teste lê todos os `src/**/*.ts` e falha se achar `console.log`. Não há lint.

## Pacote e publicação

- `package.json`:
  - `name: financeiroplus-mcp`, `version: 0.1.0`, `type: module`;
  - `bin: { "financeiroplus-mcp": "dist/index.js" }`;
  - `files: ["dist", "README.md"]`, `engines.node: ">=20"`;
  - scripts `build` (`tsc`), `pretest` (`npm run build`, porque o teste de processo usa `dist/index.js`), `test` (`vitest run`) e `prepublishOnly` (`npm run build && npm test`).
- README em português, com cinco partes:
  1. o que o MCP faz;
  2. como gerar o token;
  3. diferença entre leitura e escrita;
  4. o comando `claude mcp add`:
     - macOS/Linux: `claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- npx -y financeiroplus-mcp`;
     - Windows: `claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- cmd /c npx -y financeiroplus-mcp`;
     - usar o escopo padrão (`local`) ou `-s user`. **Não usar `-s project`**: o token iria para o `.mcp.json`, que costuma ser versionado;
  5. aviso: o token fica em texto puro no `~/.claude.json`. Tratar como senha e revogar na tela se vazar. Inclui os limites de taxa (abaixo).

  Inclui a lista de tools.
- Licença MIT, a confirmar com o usuário.
- `.gitignore`: `node_modules`, `dist`, `.env`.
- **Publicação no npm** (`npm publish`, conta do usuário) e **push no GitHub** só com autorização explícita do usuário.

## Verificação em produção

O usuário usa Windows; os comandos abaixo estão na forma do Windows.

1. O usuário gera um token **Somente leitura** e registra o MCP local, antes do npm: `npm run build` e `claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- node D:/Financeiro/FinanceiroMCP/dist/index.js`.
2. `listagem` (`lancamentotipo`), `lancamento_listar`, `extrato` e `plano_conta_listar` devolvem dados reais.
3. Uma escrita (por exemplo `centro_custo_criar`) devolve "Este token é somente leitura…".
4. Escrita real, só se o usuário autorizar: com um token de Leitura e escrita, criar um lançamento de teste, conferir que aparece no `lancamento_listar`, baixar (e conferir o status com `lancamento_obter`) e excluir.
5. Depois de publicar no npm: `claude mcp remove financeiro`, depois `claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- cmd /c npx -y financeiroplus-mcp`, e repetir o passo 2.

## Troca do MCP antigo

O MCP `api-financeiro` está registrado no escopo de projeto em `D:\Financeiro\.mcp.json` (`python D:/Financeiro/api-financeiro/server.py`). O `server.py` faz login com e-mail e senha escritos no código, sobre `http://`. Com o novo funcionando e confirmação do usuário, remover a entrada `api-financeiro` desse arquivo (ou `claude mcp remove api-financeiro -s project` em `D:\Financeiro`). Recomendação ao usuário: trocar essa senha.

## Riscos e pendências

- **Bug da API em `CartaoCreditoLancamentoService.update`** (fora do escopo do MCP): o vencimento é recalculado com `calcularDataVencimentoFatura(dataParaCalculo, diaFechamento, diaVencimento)`, sem o `parcelaOffset`. Como o `insert` grava `DataVinculoFatura = dataCompra` em todas as parcelas, editar a parcela ≥ 2 (mudando ou não a data) calcula o vencimento da 1ª e pode remanejar a parcela para a fatura da 1ª. Correção na API: passar `ParcelaAtual - 1` como offset; reproduzir em HML antes. O mesmo cálculo também atinge a parcela 1 já movida por `vincularFatura` quando `diaVencimento ≤ diaFechamento` (caso que a proteção do MCP não cobre); reproduzir os dois juntos. Até lá, o MCP só edita a parcela 1.
- **Token de escrita sem expiração na configuração local:** risco aceito na spec da API. O README orienta a escolher validade e a revogar se vazar.
- **Mudança de contrato na API**, como renomear um campo: as tools quebram com 400. Não há versionamento de API, então isso vira manutenção do MCP. Os testes por tabela e a seção "Campos por tool" documentam o contrato esperado.
- **Limites de taxa:** o token usa o `rateLimitByUser` do dono, e um agente em loop pode bloquear temporariamente o próprio usuário no Web. O MCP só repassa a mensagem do 429; isso fica documentado no README.
- **`lancamento_baixar` alterna o status:** uma repetição desfaz a baixa. Mitigado pela descrição, pelo `idempotentHint: false` e pela sugestão de usar `lancamento_atualizar`.
