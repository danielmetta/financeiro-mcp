# FinanceiroMCP — design

Data: 2026-12-04 · Repositório: https://github.com/danielmetta/financeiro-mcp · Pacote npm: `financeiroplus-mcp` (nome livre em 2026-12-04)

## Objetivo

Um servidor MCP (stdio) para o Claude Code ler e alterar os dados financeiros de um usuário do Financeiro Plus: lançamentos (pagamentos e recebimentos), transferências, extrato, compras no cartão, plano de contas, centros de custo, receitas e contas bancárias.

A autenticação usa o **token de integração** que o usuário gera na tela "Tokens de Integração" do Web, com escopo `financeiro:leitura` ("Somente leitura") ou `financeiro:escrita` ("Leitura e escrita"). Não há senha na configuração. A API que aceita esses escopos está em produção desde 2026-12-04 (FinanceiroAPI PR #11, spec `FinanceiroAPI/docs/superpowers/specs/2026-12-04-tokens-escopos-mcp-design.md`).

## Decisões (do usuário)

1. TypeScript com `@modelcontextprotocol/sdk`, transporte stdio.
2. **Uma tool por operação** (33 tools), com nomes claros.
3. **Só produção.** A URL do gateway e a `x-api-key` ficam fixas no código. A chave é a mesma que já está no bundle público do Web, então não é segredo. Só o token vem da configuração.
4. Proteção de escrita: anotações `readOnlyHint` e `destructiveHint`, mais a permissão por tool do Claude Code. Não há parâmetro `confirmar`. Um token "Somente leitura" bloqueia toda escrita na API.
5. **Só IDs** nas tools de escrita. O Claude descobre os IDs com as tools de consulta (`listagem`, `*_listar`). O MCP não resolve nomes.
6. Distribuição pelo **npm público**: `claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- npx -y financeiroplus-mcp`.

## Fora do escopo

HML ou troca de ambiente, resolução de nomes, resumos calculados no MCP, mais de uma conta por instalação, e as rotas que o token não alcança: dividir, envio a amigo, NF-e, WhatsApp, reconhecimento de comprovante, dashboard, configuração, usuário, alertas, suporte e a escrita do cadastro de cartão. Pela matriz da API, essas rotas respondem 401 no gateway.

## Arquitetura

```
src/
├── index.ts          # lê FINANCEIRO_TOKEN, cria o McpServer, registra as tools, conecta StdioServerTransport
├── api.ts            # cliente HTTP (fetch nativo): request(method, path, body?) → JSON; traduz erros
└── tools/
    ├── lancamentos.ts  # lancamento_*, transferencia_criar, extrato
    ├── cartao.ts       # cartao_listar/_obter, cartao_compra_*
    ├── cadastros.ts    # plano_conta_*, centro_custo_*, receita_*, conta_bancaria_* (gerado por uma função para os 4 recursos)
    └── listagem.ts     # listagem
```

- **`api.ts`**
  - Constantes `BASE_URL` (gateway de produção, stage `/financeiro`) e `API_KEY`. Pegar os valores do `.env` do FinanceiroWeb (`VITE_API_BASE_URL` e `VITE_API_KEY` de produção) na implementação.
  - Cada chamada envia `x-api-key`, `x-integration-key` e `Content-Type: application/json`. Timeout de 30 s com `AbortSignal.timeout`.
  - Tradução de erros: lança `ApiError` com a mensagem abaixo, e a tool devolve `{ isError: true, content: [{ type: 'text', text }] }`.

    | Situação | Texto devolvido |
    |---|---|
    | 401 | "Token inválido, revogado ou expirado. Gere outro na tela Tokens de Integração do Financeiro Plus." |
    | 403 com `erro: 'Escopo insuficiente'` | "Este token é somente leitura. Gere um token de Leitura e escrita para alterar dados." |
    | outro 403 | a mensagem da API |
    | 400 | a `mensagem` (ou o `erro`) da API, sem alteração, por exemplo "Plano de Conta não encontrado!" |
    | outros status | `Erro <status> da API: <mensagem ou corpo>` |
    | rede ou timeout | "Não foi possível falar com a API do Financeiro Plus: <motivo>" |

  - Corpo vazio (por exemplo um 401 sem corpo do cadastro) não pode quebrar o parse.
- **`index.ts`**: sem `FINANCEIRO_TOKEN`, escreve no **stderr** "Defina FINANCEIRO_TOKEN com um token gerado na tela Tokens de Integração" e sai com código 1. **Nunca** escreve no stdout, que é o canal do protocolo.
- **Retorno das tools:** o JSON da API como texto (`JSON.stringify(data, null, 2)`), sem remodelar. A paginação vem como a API devolve (`TotalRegistros`, `TotalPaginas`, `Registros`).
- **Validação:** cada tool declara `inputSchema` em Zod com os campos e as regras do schema da API correspondente: mesmo nome de campo, obrigatoriedade, `number` inteiro positivo para IDs e data `YYYY-MM-DD`. Entrada inválida é rejeitada pelo SDK sem chamar a API.
- **Descrições:** em português, uma ou duas linhas. Dizem o que a tool faz e de onde vêm os IDs, por exemplo "IDs de tipo e status: use `listagem` com `action=lancamentotipo`/`lancamentostatus`".
- **Dependências:** só `@modelcontextprotocol/sdk` e `zod` (a versão que o SDK pede). Node ≥ 18, por causa do `fetch` nativo.

## Tools

Legenda: 🔍 `readOnlyHint: true` · ⚠️ `destructiveHint: true` · sem marca: escrita não destrutiva (`readOnlyHint: false`, `destructiveHint: false`). Todas com `openWorldHint: false`.

A fonte da verdade para os campos de cada rota são os services da FinanceiroAPI (branch `main`): `fp-api-lancamento/src/services/LancamentoService.ts`, `CartaoCreditoLancamentoService.ts` e os services de `fp-api-cadastro/src/services/`. O plano de implementação lista os campos exatos de cada tool.

### Lançamentos (fp-api-lancamento)

| Tool | Rota | Notas |
|---|---|---|
| `lancamento_listar` 🔍 | `POST /lancamento/pesquisar` | filtros e página como no `search` do service |
| `lancamento_obter` 🔍 | `GET /lancamento/{lancamentoId}` | |
| `lancamento_criar` | `POST /lancamento` | campos do `insertSchema` (tipo, status, conta, plano, descrição, valor, vencimento; opcionais centro de custo, receita, parcela e quantidade, observação) |
| `lancamento_atualizar` | `PUT /lancamento` | `lancamentoId` + campos do schema de update |
| `lancamento_baixar` | `GET /lancamento/baixar/{lancamentoId}` | marca como pago ou recebido |
| `lancamento_excluir` ⚠️ | `DELETE /lancamento/{lancamentoId}` | |
| `transferencia_criar` | `POST /lancamento/transferencia` | **`planoContaIdOrigem` e `planoContaIdDestino` obrigatórios no MCP**, mesmo opcionais na API: sem eles, a `View_Lancamento` (INNER JOIN com `PlanoConta`) esconde os lançamentos do `pesquisar` (visto no smoke de HML de 2026-12-04) |
| `extrato` 🔍 | `POST /lancamento/extrato` | campos do `extrato` do service |

### Cartão (cadastro: leitura; lançamento: compras)

| Tool | Rota |
|---|---|
| `cartao_listar` 🔍 | `GET /cartaoCredito` |
| `cartao_obter` 🔍 | `GET /cartaoCredito/{cartaoCreditoId}` |
| `cartao_compra_listar` 🔍 | `POST /cartaoCreditoLancamento/pesquisar` |
| `cartao_compra_obter` 🔍 | `GET /cartaoCreditoLancamento/{id}` |
| `cartao_compra_criar` | `POST /cartaoCreditoLancamento` |
| `cartao_compra_atualizar` | `PUT /cartaoCreditoLancamento` |
| `cartao_compra_vincular_fatura` | `PUT /cartaoCreditoLancamento/vincularFatura` |
| `cartao_compra_excluir` ⚠️ | `DELETE /cartaoCreditoLancamento/{id}` |

`GET /cartaoCreditoLancamento/{cartaoCreditoId}/{lancamentoId}` fica de fora por ser redundante com `cartao_compra_listar`.

### Cadastros (fp-api-cadastro): `plano_conta`, `centro_custo`, `receita`, `conta_bancaria`

| Sufixo | Rota |
|---|---|
| `_listar` 🔍 | `POST /<recurso>/pesquisar` |
| `_obter` 🔍 | `GET /<recurso>/{id}` |
| `_criar` | `POST /<recurso>` |
| `_atualizar` | `PUT /<recurso>`, que exige `ativo` como a API |
| `_excluir` ⚠️ | `DELETE /<recurso>/{id}` |

Há uma tool a mais: `plano_conta_listar_principais` 🔍 → `GET /planoConta/listar/principal`.

Recursos da API: `planoConta`, `centroCusto`, `receita`, `contaBancaria`.

### Referência

`listagem` 🔍 → `GET /listagem?action=<action>&ativo=1`, com `action` ∈ `lancamentotipo`, `lancamentostatus`, `parcela`, `pessoatipo`, `contabancaria`, `centrocusto`, `receita` (enum no schema).

**Total:** 8 + 8 + 21 + 1 = **38 tools**. O número 33 apresentado no desenho não contava os `_obter` dos cadastros.

## Testes (Jest + ts-jest, `fetch` simulado com `jest.spyOn(global, 'fetch')`)

1. **`api.ts`**
   - monta `BASE_URL + path` e manda os três headers, com o token vindo do argumento e não de variável global;
   - traduz cada linha da tabela de erros, inclusive corpo vazio e timeout.
2. **Tools, por tabela**
   - para cada tool, uma entrada válida chama o método, o caminho e o corpo esperados, e devolve o JSON como texto;
   - para as de escrita, uma entrada inválida (ID faltando ou negativo) é rejeitada sem chamar `fetch`.
3. **Anotações:** toda tool `_listar`, `_obter`, `extrato`, `listagem` e `cartao_*` de leitura tem `readOnlyHint: true`; toda `_excluir` tem `destructiveHint: true`; nenhuma outra tem `destructiveHint`.
4. **Servidor:** com `InMemoryTransport` e um `Client` do SDK, `listTools` devolve as 38 tools; sem `FINANCEIRO_TOKEN`, o processo sai com 1 e nada vai para o stdout.
5. **`transferencia_criar`:** recusa entrada sem os planos de contas.

## Pacote e publicação

- `package.json`:
  - `name: financeiroplus-mcp`, `version: 0.1.0`, `type: module` (o SDK é ESM);
  - `bin: { "financeiroplus-mcp": "dist/index.js" }`, com shebang `#!/usr/bin/env node` no `index.ts`;
  - `files: ["dist", "README.md"]`, `engines.node >= 18`;
  - scripts `build` (tsc), `test` (jest) e `prepublishOnly` (`npm run build && npm test`).
- README em português, com cinco partes:
  1. o que o MCP faz;
  2. como gerar o token;
  3. diferença entre leitura e escrita;
  4. o comando `claude mcp add`;
  5. aviso para tratar o token como senha e revogar na tela se vazar.

  Inclui a lista de tools.
- Licença MIT, a confirmar com o usuário.
- `.gitignore`: `node_modules`, `dist`, `.env`.
- **Publicação no npm** (`npm publish`, conta do usuário) e **push no GitHub** só com autorização explícita do usuário.

## Verificação em produção

1. O usuário gera um token **Somente leitura** e registra o MCP localmente (`claude mcp add ... -- node <repo>/dist/index.js` antes do npm).
2. `listagem` (`lancamentotipo`), `lancamento_listar`, `extrato` e `plano_conta_listar` devolvem dados reais.
3. Uma escrita (por exemplo `centro_custo_criar`) devolve "Este token é somente leitura…".
4. Escrita real, só se o usuário autorizar: com um token de Leitura e escrita, criar, baixar e excluir um lançamento de teste na conta dele.
5. Depois de publicar no npm: reinstalar com `npx -y financeiroplus-mcp` e repetir o passo 2.

## Troca do MCP antigo

Com o novo funcionando e confirmação do usuário, remover o MCP `api-financeiro` (`D:\Financeiro\api-financeiro\server.py`, que faz login com e-mail e senha escritos no código, sobre `http://`) da configuração do Claude Code. Recomendação ao usuário: trocar essa senha.

## Riscos

- **Token de escrita sem expiração na configuração local:** risco aceito na spec da API. O README orienta a escolher validade e a revogar se vazar.
- **Mudança de contrato na API**, como renomear um campo: as tools quebram com 400. Não há versionamento de API, então isso vira manutenção do MCP. Os testes por tabela documentam o contrato esperado.
- **Limites de taxa:** o token usa o `rateLimitByUser` do dono, e um agente em loop pode bloquear temporariamente o próprio usuário no Web. Não há mitigação no MCP; isso fica documentado no README.
