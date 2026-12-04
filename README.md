# financeiroplus-mcp

Servidor MCP para o [Claude Code](https://docs.claude.com/claude-code) ler e alterar os seus dados no **Financeiro Plus**: pagamentos e recebimentos, transferências, extrato, compras no cartão, plano de contas, centros de custo, receitas e contas bancárias.

O servidor fala com a API de produção do Financeiro Plus usando um **token de integração** seu. Não há senha na configuração.

## 1. O que ele faz

São 38 tools, uma por operação:

| Grupo | Tools |
|---|---|
| Lançamentos | `lancamento_listar`, `lancamento_obter`, `lancamento_criar`, `lancamento_atualizar`, `lancamento_baixar`, `lancamento_excluir`, `transferencia_criar`, `extrato` |
| Cartão | `cartao_listar`, `cartao_obter`, `cartao_compra_listar`, `cartao_compra_obter`, `cartao_compra_criar`, `cartao_compra_atualizar`, `cartao_compra_vincular_fatura`, `cartao_compra_excluir` |
| Plano de contas | `plano_conta_listar`, `plano_conta_listar_principais`, `plano_conta_obter`, `plano_conta_criar`, `plano_conta_atualizar`, `plano_conta_excluir` |
| Centros de custo | `centro_custo_listar`, `centro_custo_obter`, `centro_custo_criar`, `centro_custo_atualizar`, `centro_custo_excluir` |
| Receitas | `receita_listar`, `receita_obter`, `receita_criar`, `receita_atualizar`, `receita_excluir` |
| Contas bancárias | `conta_bancaria_listar`, `conta_bancaria_obter`, `conta_bancaria_criar`, `conta_bancaria_atualizar`, `conta_bancaria_excluir` |
| Referência | `listagem` (tipos e status de lançamento, parcelas, tipos de pessoa, contas, centros de custo e receitas) |

As tools de escrita recebem só IDs. O Claude descobre os IDs com `listagem` e com as tools `*_listar`.

Ficam de fora: dividir lançamento, envio a amigo, NF-e, WhatsApp, comprovantes, dashboard, configuração, usuário, alertas, suporte e o cadastro de cartões (só leitura). O token de integração não tem acesso a essas rotas.

## 2. Como gerar o token

1. Entre no Financeiro Plus pelo navegador.
2. Abra a tela **Tokens de Integração**.
3. Crie um token, escolha o escopo (veja abaixo) e a validade.
4. Copie o token (`fin_` seguido de 64 caracteres). Ele só aparece uma vez.

## 3. Leitura ou escrita

- **Somente leitura** (`financeiro:leitura`): o Claude consulta, mas a API recusa qualquer alteração. A tool responde "Este token é somente leitura…".
- **Leitura e escrita** (`financeiro:escrita`): o Claude pode criar, alterar e excluir.

Comece com um token Somente leitura. As tools de escrita vêm marcadas para o Claude Code (`readOnlyHint`/`destructiveHint`), que pede sua permissão antes de usá-las. As de exclusão vêm marcadas como destrutivas.

Atenção: `lancamento_baixar` **alterna** entre Pago e Não Pago. Chamar duas vezes desfaz a baixa.

## 4. Instalação no Claude Code

Precisa do Node.js 20 ou mais novo.

macOS e Linux:

```bash
claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- npx -y financeiroplus-mcp
```

Windows:

```bash
claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- cmd /c npx -y financeiroplus-mcp
```

Use o escopo padrão (`local`) ou `-s user` (vale para todos os seus projetos).

**Não use `-s project`**: o token iria para o `.mcp.json` do projeto, que costuma ser versionado no git.

Para trocar o token: `claude mcp remove financeiro` e rode o `claude mcp add` de novo.

## 5. Segurança e limites

- O token fica em texto puro no `~/.claude.json`. Trate-o como uma senha. Se ele vazar, revogue na tela Tokens de Integração e gere outro.
- Prefira um token com validade. Um token de escrita sem validade fica ativo até você revogar.
- O token usa o mesmo limite de requisições da sua conta. Um agente em loop pode bloquear você por alguns minutos também no Web. Quando isso acontece, a tool devolve a mensagem da API ("Muitas requisições. Tente novamente em N minutos.").

## Desenvolvimento

Node ≥ 20.19.

```bash
npm install   # no npm 10.9, se falhar com "edgesOut": npx -y npm@11 install
npm test      # build + testes (Vitest)
```
