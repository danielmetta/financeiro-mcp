# FinanceiroMCP Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar o `financeiroplus-mcp`, um servidor MCP (stdio) com 38 tools para o Claude Code ler e alterar os dados de um usuário do Financeiro Plus usando só o token de integração (`fin_...`).

**Architecture:** `src/api.ts` é um cliente `fetch` fino (URL do gateway de produção e `x-api-key` fixas; o token entra por argumento) que traduz os erros da API em mensagens em português. As tools são **tabelas de definições** (`Tool[]`) em `src/tools/*.ts`, registradas por um único laço em `src/tools/comum.ts`; os cadastros saem de uma fábrica. `src/server.ts` (`createServer(token)`) não tem I/O; `src/index.ts` lê e valida `FINANCEIRO_TOKEN` e liga o `StdioServerTransport`.

**Tech Stack:** Node ≥ 20.19 para desenvolver (`engines` publicado: `>=20`), TypeScript 5 (ESM, `NodeNext`), `@modelcontextprotocol/sdk` 1.x (`^1.32`), `zod` 4, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-12-04-financeiro-mcp-design.md` (aprovada). Fonte dos campos: FinanceiroAPI `origin/main` (`fp-api-lancamento/src/services/{Lancamento,Extrato,CartaoCreditoLancamento}Service.ts`, `fp-api-cadastro/src/services/{PlanoConta,CentroCusto,Receita,ContaBancaria,CartaoCredito,Listagem}Service.ts`), conferidos em 2026-12-04.

---

## Fatos do SDK conferidos (1.32.2, instalado num diretório de rascunho em 2026-12-04)

- Imports: `@modelcontextprotocol/sdk/server/mcp.js` (`McpServer`), `.../server/stdio.js` (`StdioServerTransport`), `.../client/index.js` (`Client`), `.../inMemory.js` (`InMemoryTransport.createLinkedPair()` → `[clientTransport, serverTransport]`), `.../types.js` (`type ToolAnnotations`).
- `server.registerTool(nome, { description, inputSchema, annotations }, handler)` aceita `inputSchema` como raw shape do Zod 4 (`z.ZodRawShape`), inclusive `{}`. O `tsc` estrito passa com uma tabela `Tool[]` cujo `shape` é `ZodRawShape`.
- `listTools` devolve as `annotations` **exatamente** como registradas (o SDK não injeta padrões).
- Entrada inválida **não** lança no cliente: o `callTool` devolve `{ isError: true, content: [{ type: 'text', text: 'MCP error -32602: Input validation error: ...' }] }` e o handler não roda.
- Exceção lançada no handler vira `{ isError: true, content: [{ type: 'text', text: error.message }] }`. Por isso as tools só lançam `ApiError`/`Error` com o texto final; não há `try/catch` nas tools.
- O SDK repassa ao handler o resultado do `safeParse`: campos desconhecidos são descartados e os `.default()` aplicados.
- Um processo `node dist/index.js` com stdin fechado responde ao `initialize` que recebeu e sai com código 0.
- **npm 10.9.x** (o do Node 22.13 deste PC) falha no primeiro `npm install` deste conjunto com `Cannot read properties of null (reading 'edgesOut')` (bug do arborist com peer deps do Vitest). Contorno: `npx -y npm@11 install`. Depois que o `package-lock.json` existe, o `npm ci`/`npm install` do npm 10 funciona.

## Decisões de implementação (onde a spec deixa margem)

1. **Fábrica dos cadastros devolve `Tool[]`** (`cadastro(cfg)`) em vez de registrar direto (`registrarCadastro(server, api, cfg)` da spec). Mesmo efeito; as quatro tabelas viram um array só e o registro fica num laço.
2. **Arquivo extra `src/tools/comum.ts`** com o tipo `Tool`, o laço `registrar`, as anotações e os tipos Zod comuns (`id`, `data`, `pagina`). Evita repetir em quatro arquivos.
3. **Paginação sem `.default()`**: `paginaAtual`/`itensPorPagina` são opcionais e, se omitidos, a API aplica 1 e 48. O único `.default()` é o `escopo: 'unica'` do `cartao_compra_excluir`, porque a spec manda o MCP sempre enviá-lo. No `cartao_compra_vincular_fatura` o `escopo` é opcional (padrão da API).
4. **Corpo vazio num erro** (ex.: 502 sem corpo): a mensagem vira `resposta vazia` → `Erro 502 da API: resposta vazia`. A spec não define esse texto.
5. **200 com corpo não-JSON** devolve o texto bruto (não acontece hoje; evita quebrar).
6. **`cartao_compra_atualizar` com `ParcelaAtual` ausente ou `null`** trata como parcela 1 (segue para o `PUT`).
7. **`valor` das compras no cartão** fica `z.number()` (sem `> 0`), igual à API e à tabela "Campos por tool"; o `> 0` da spec vale só para `lancamento_*` e `transferencia_criar`.
8. **Licença:** a spec diz "MIT, a confirmar". O `package.json` sai sem `license` e o `LICENSE` só é criado na Chunk 5, depois da confirmação.
9. **`.omc/`** (estado local do oh-my-claudecode, já presente no repositório) entra no `.gitignore`.

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `package.json` | Pacote `financeiroplus-mcp` 0.1.0, ESM, `bin`, `files`, `engines`, scripts `build`/`pretest`/`test`/`prepublishOnly`, dependências fixadas |
| `package-lock.json` | Lock gerado pelo npm (commitado) |
| `tsconfig.json` | `NodeNext`, ES2022, `strict`, `src` → `dist` |
| `.gitignore` | `node_modules`, `dist`, `.env`, `.omc` |
| `README.md` | Documentação em português (stub na Task 1, completo na Task 12) |
| `src/api.ts` | `BASE_URL`, `API_KEY`, `ApiError`, `createApi(token)` → `request(method, path, { body, query })`; tradução de erros |
| `src/tools/comum.ts` | Tipo `Tool`, `registrar(server, api, tools)`, anotações `LEITURA`/`ESCRITA`/`EXCLUSAO`, Zod `id`/`data`/`pagina`, regra `datasJuntas` |
| `src/tools/listagem.ts` | Tool `listagem` |
| `src/tools/lancamentos.ts` | 8 tools: `lancamento_*`, `transferencia_criar`, `extrato` |
| `src/tools/cartao.ts` | 8 tools: `cartao_listar/_obter`, `cartao_compra_*` (GET antes do PUT no atualizar) |
| `src/tools/cadastros.ts` | Fábrica `cadastro(cfg)` + 4 configurações + `plano_conta_listar_principais` = 21 tools |
| `src/server.ts` | `createServer(token): McpServer` com as 38 tools; sem I/O e sem `process.env` |
| `src/index.ts` | Shebang; valida `FINANCEIRO_TOKEN` (`^fin_[0-9a-f]{64}$`); stderr + `exit(1)`; conecta o stdio |
| `test/fetch.ts` | Ajudantes: `TOKEN`, `mockFetch(...respostas)`, `chamada(spy, n)` |
| `test/cliente.ts` | Ajudantes: `conectar()` (Client + InMemoryTransport), `texto(r)`, `conferirCaso`, `conferirRecusa`, `sem(obj, campo)` |
| `test/api.test.ts` | URL, headers, query, tradução de cada erro, token fora do `ApiError` |
| `test/listagem.test.ts` | `listagem` e erro da API virando `isError` |
| `test/lancamentos.test.ts` | Rotas das 8 tools, recusas e exceções de obrigatoriedade |
| `test/cartao.test.ts` | Rotas das 8 tools, recusas, GET antes do PUT |
| `test/cadastros.test.ts` | Rotas das 21 tools, recusas |
| `test/server.test.ts` | 38 tools, anotações exatas por nome, trechos obrigatórios das descrições |
| `test/processo.test.ts` | `dist/index.js` em processo filho: sem token, token inválido, token válido, shebang |
| `test/sem-console-log.test.ts` | Falha se algum `src/**/*.ts` tiver `console.log` |

Os testes ficam fora de `src`, então o `tsc` não os compila nem os põe em `dist`. O Vitest roda TypeScript/ESM e resolve `../src/x.js` para `../src/x.ts` sem configuração (conferido), por isso não há `vitest.config.ts`.

Convenção de commit: mensagem em português e, no fim, a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Todos os comandos abaixo rodam no Git Bash, em `D:/Financeiro/FinanceiroMCP`, salvo indicação.

---

## Chunk 1: Scaffold e cliente HTTP

### Task 1: Scaffold do pacote

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `README.md`
- Create (gerado): `package-lock.json`

- [ ] **Step 1: Conferir o Node**

Run: `node --version`
Expected: `v20.19.0` ou maior (ou `v22.12.0`+). Se for menor, pare e avise o usuário: o Vitest 4 puxa o Vite 8, que exige `^20.19.0 || >=22.12.0`.

- [ ] **Step 2: Criar `package.json`**

```json
{
  "name": "financeiroplus-mcp",
  "version": "0.1.0",
  "description": "Servidor MCP (stdio) para o Claude Code ler e alterar os dados do Financeiro Plus com um token de integração",
  "type": "module",
  "bin": {
    "financeiroplus-mcp": "dist/index.js"
  },
  "files": [
    "dist",
    "README.md"
  ],
  "engines": {
    "node": ">=20"
  },
  "scripts": {
    "build": "tsc",
    "pretest": "npm run build",
    "test": "vitest run",
    "prepublishOnly": "npm run build && npm test"
  },
  "repository": {
    "type": "git",
    "url": "git+https://github.com/danielmetta/financeiro-mcp.git"
  },
  "keywords": [
    "mcp",
    "claude",
    "financeiro-plus"
  ],
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.32.0",
    "zod": "^4.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "typescript": "^5.0.0",
    "vitest": "^4.0.0"
  }
}
```

- [ ] **Step 3: Criar `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "rootDir": "src",
    "outDir": "dist",
    "strict": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

- [ ] **Step 4: Criar `.gitignore`**

```
node_modules
dist
.env
.omc
```

- [ ] **Step 5: Criar o `README.md` provisório** (o completo vem na Task 12)

```markdown
# financeiroplus-mcp

Servidor MCP para o Claude Code acessar o Financeiro Plus com um token de integração. Em desenvolvimento.
```

- [ ] **Step 6: Instalar as dependências**

Run: `npm install`
Expected: termina sem erro. Se falhar com `Cannot read properties of null (reading 'edgesOut')`, rode `npx -y npm@11 install` (bug do npm 10.9).

- [ ] **Step 7: Conferir as versões resolvidas**

Run: `npm ls --depth=0`
Expected: `@modelcontextprotocol/sdk@1.32.x` (1.x, **não** 2.x), `zod@4.x`, `vitest@4.x`, `typescript@5.x`, `@types/node@20.x`.

Run: `npx tsc --version && npx vitest --version`
Expected: `Version 5.x` e `vitest/4.x`.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json tsconfig.json .gitignore README.md
git commit -m "chore: scaffold do pacote financeiroplus-mcp

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: `api.ts`: requisição, headers e chave de produção

**Files:**
- Create: `test/fetch.ts`, `test/api.test.ts`, `src/api.ts`

- [ ] **Step 1: Criar os ajudantes de `fetch` dos testes** (`test/fetch.ts`)

```ts
import { vi } from 'vitest';

export const TOKEN = 'fin_' + '0'.repeat(64);

type Resposta = { status?: number; body?: unknown };

// Cada chamada ao fetch consome a próxima resposta (a última se repete). Sem argumentos: 200 com {"ok":true}.
// body string vai como texto bruto; undefined vira corpo vazio; o resto vira JSON.
export function mockFetch(...respostas: Resposta[]) {
  const fila = respostas.length ? respostas : [{ body: { ok: true } }];
  let i = 0;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    const r = fila[Math.min(i++, fila.length - 1)];
    const corpo = r.body === undefined ? '' : typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return new Response(corpo, { status: r.status ?? 200 });
  });
}

// Lê a n-ésima chamada ao fetch como { method, path (sem /financeiro), query, body }
export function chamada(spy: ReturnType<typeof mockFetch>, n = 0) {
  const [url, init] = spy.mock.calls[n] as [string, RequestInit];
  const u = new URL(url);
  return {
    method: init.method,
    path: u.pathname.replace(/^\/financeiro/, ''),
    query: Object.fromEntries(u.searchParams),
    body: init.body ? JSON.parse(init.body as string) : undefined,
  };
}
```

- [ ] **Step 2: Escrever o teste que falha** (`test/api.test.ts`)

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_KEY, BASE_URL, createApi } from '../src/api.js';
import { mockFetch, TOKEN } from './fetch.js';

afterEach(() => vi.restoreAllMocks());

describe('requisição', () => {
  it('usa o gateway de produção e uma x-api-key preenchida', () => {
    expect(BASE_URL).toBe('https://gateway.financeiroplus.com.br/financeiro');
    expect(API_KEY).toMatch(/^[A-Za-z0-9]{20,}$/);
  });

  it('monta a URL, manda os três headers e o corpo em JSON', async () => {
    const spy = mockFetch({ body: { ok: 1 } });
    expect(await createApi(TOKEN)('POST', '/lancamento/pesquisar', { body: { a: 1 } })).toEqual({ ok: 1 });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/lancamento/pesquisar`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'x-api-key': API_KEY, 'x-integration-key': TOKEN, 'Content-Type': 'application/json' });
    expect(init.body).toBe('{"a":1}');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('põe a query na URL e não manda corpo sem body', async () => {
    const spy = mockFetch();
    await createApi(TOKEN)('GET', '/listagem', { query: { action: 'parcela', ativo: '1' } });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/listagem?action=parcela&ativo=1`);
    expect(init.body).toBeUndefined();
  });

  it('usa o token de cada instância, sem estado global', async () => {
    const spy = mockFetch();
    const outro = 'fin_' + 'f'.repeat(64);
    await createApi(TOKEN)('GET', '/a');
    await createApi(outro)('GET', '/b');
    const headers = spy.mock.calls.map(([, init]) => (init as RequestInit).headers as Record<string, string>);
    expect(headers.map((h) => h['x-integration-key'])).toEqual([TOKEN, outro]);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run test/api.test.ts`
Expected: FAIL — `Failed to load url ../src/api.js` (o arquivo não existe).

- [ ] **Step 4: Puxar as variáveis de produção e conferir a chave sem imprimi-la**

O `.env` do FinanceiroWeb aponta para HML e **não serve**. Puxe as variáveis de produção da Vercel para um arquivo temporário fora de qualquer repositório. **Nenhuma chave é impressa**: as duas são comparadas por `sha256sum`.

```bash
cd D:/Financeiro/FinanceiroWeb
vercel env pull "$TEMP/fw-prod.env" --environment=production --yes
grep -E '^VITE_API_URL=' "$TEMP/fw-prod.env"
echo "prod=$(grep -E '^VITE_API_KEY=' "$TEMP/fw-prod.env" | head -1 | cut -d= -f2- | tr -d '"\r' | sha256sum | cut -c1-12) hml=$(grep -E '^VITE_API_KEY=' .env | head -1 | cut -d= -f2- | tr -d '"\r' | sha256sum | cut -c1-12)"
cd D:/Financeiro/FinanceiroMCP
```

Expected: `VITE_API_URL` aponta para `https://gateway.financeiroplus.com.br/financeiro` (com ou sem barra final; a URL não é segredo) e os dois hashes são **diferentes**. O hash `e3b0c44298fc` é o de uma chave vazia. Se o `vercel` pedir login ou o projeto não estiver ligado, pare e peça ao usuário. Se a URL não for a de produção, se os hashes forem iguais ou se aparecer `e3b0c44298fc`, rode `rm -f "$TEMP/fw-prod.env"`, pare e avise. Não apague o arquivo agora: o Step 6 lê a chave dele.

- [ ] **Step 5: Implementação mínima** (`src/api.ts`, com o placeholder `COLE_AQUI_A_VITE_API_KEY_DE_PRODUCAO`, que o Step 6 substitui)

```ts
export const BASE_URL = 'https://gateway.financeiroplus.com.br/financeiro';
// x-api-key pública: a mesma que já está no bundle do Web de produção; não é segredo
export const API_KEY = 'COLE_AQUI_A_VITE_API_KEY_DE_PRODUCAO';

export class ApiError extends Error {
  // Guarda só status e mensagem: nunca headers, para o token não vazar em log ou erro
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Opcoes = { body?: unknown; query?: Record<string, string> };
export type Api = (method: string, path: string, opcoes?: Opcoes) => Promise<unknown>;

export function createApi(token: string): Api {
  return async (method, path, { body, query } = {}) => {
    const url = BASE_URL + path + (query ? `?${new URLSearchParams(query)}` : '');
    const res = await fetch(url, {
      method,
      headers: { 'x-api-key': API_KEY, 'x-integration-key': token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const texto = await res.text();
    return texto ? JSON.parse(texto) : undefined;
  };
}
```

- [ ] **Step 6: Gravar a chave em `src/api.ts` direto do arquivo temporário e apagá-lo** (a chave não passa pelo chat)

```bash
KEY=$(grep -E '^VITE_API_KEY=' "$TEMP/fw-prod.env" | head -1 | cut -d= -f2- | tr -d '"\r')
[ -n "$KEY" ] && sed -i "s|COLE_AQUI_A_VITE_API_KEY_DE_PRODUCAO|$KEY|" src/api.ts
unset KEY
rm -f "$TEMP/fw-prod.env"
grep -q COLE_AQUI src/api.ts && echo FALTA_CHAVE || echo CHAVE_OK
ls "$TEMP/fw-prod.env" 2>/dev/null || echo TEMP_APAGADO
```

Expected: `CHAVE_OK` e `TEMP_APAGADO`. Não exiba `src/api.ts` no chat.

- [ ] **Step 7: Rodar e ver passar**

Run: `npx vitest run test/api.test.ts`
Expected: PASS (4 testes). Se o primeiro falhar em `API_KEY`, a chave não foi gravada.

- [ ] **Step 8: Commit**

```bash
git add src/api.ts test/fetch.ts test/api.test.ts
git commit -m "feat: cliente HTTP da API do Financeiro Plus

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: `api.ts`: tradução de erros

**Files:**
- Modify: `src/api.ts`, `test/api.test.ts`

- [ ] **Step 1: Escrever o teste que falha** (acrescentar ao fim de `test/api.test.ts`; acrescentar `SOMENTE_LEITURA, TOKEN_INVALIDO` ao import de `../src/api.js`)

```ts
describe('tradução de erros', () => {
  it.each([
    ['401', 401, '', TOKEN_INVALIDO],
    ['403 de escopo', 403, { erro: 'Escopo insuficiente' }, SOMENTE_LEITURA],
    ['outro 403 com erro', 403, { erro: 'Rota disponível apenas para usuários autenticados' }, 'Rota disponível apenas para usuários autenticados'],
    ['403 do gateway', 403, { message: 'Forbidden' }, 'Forbidden'],
    ['400', 400, { erro: true, mensagem: 'Plano de Conta não encontrado!' }, 'Plano de Conta não encontrado!'],
    ['429 da API', 429, { erro: true, mensagem: 'Muitas requisições. Tente novamente em 5 minutos.' }, 'Muitas requisições. Tente novamente em 5 minutos.'],
    ['429 do gateway', 429, { message: 'Too Many Requests' }, 'Too Many Requests'],
    ['500 com código', 500, { erro: true, mensagem: 'Erro interno', codigo: 'abc-123' }, 'Erro 500 da API: Erro interno (código abc-123)'],
    ['500 sem código', 500, { mensagem: 'Erro interno' }, 'Erro 500 da API: Erro interno'],
    ['status desconhecido com texto bruto', 502, 'x'.repeat(400), `Erro 502 da API: ${'x'.repeat(300)}`],
    ['corpo vazio num erro', 503, undefined, 'Erro 503 da API: resposta vazia'],
    ['200 com corpo vazio', 200, undefined, 'Registro não encontrado'],
  ])('%s', async (_nome, status, body, esperado) => {
    mockFetch({ status, body });
    await expect(createApi(TOKEN)('GET', '/x')).rejects.toMatchObject({ name: 'ApiError', status, message: esperado });
  });

  it('200 com texto não-JSON devolve o texto', async () => {
    mockFetch({ body: 'OK' });
    expect(await createApi(TOKEN)('GET', '/x')).toBe('OK');
  });

  it.each([
    ['rede', new TypeError('fetch failed'), 'fetch failed'],
    ['timeout', new DOMException('The operation was aborted due to timeout', 'TimeoutError'), 'The operation was aborted due to timeout'],
  ])('%s', async (_nome, falha, motivo) => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(falha);
    await expect(createApi(TOKEN)('GET', '/x')).rejects.toMatchObject({
      name: 'ApiError',
      message: `Não foi possível falar com a API do Financeiro Plus: ${motivo}`,
    });
  });

  it('o ApiError não contém o token', async () => {
    mockFetch({ status: 401 });
    const erro = await createApi(TOKEN)('GET', '/x').catch((e: unknown) => e as Error);
    expect(JSON.stringify({ ...erro, message: erro.message, stack: erro.stack })).not.toContain(TOKEN);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/api.test.ts`
Expected: FAIL — `SOMENTE_LEITURA`/`TOKEN_INVALIDO` indefinidos e as promessas resolvem em vez de rejeitar (`promise resolved "..." instead of rejecting`).

- [ ] **Step 3: Implementação mínima** — em `src/api.ts`, acrescentar as constantes logo abaixo de `API_KEY`:

```ts
export const TOKEN_INVALIDO = 'Token inválido, revogado ou expirado. Gere outro na tela Tokens de Integração do Financeiro Plus.';
export const SOMENTE_LEITURA = 'Este token é somente leitura. Gere um token de Leitura e escrita para alterar dados.';
```

e trocar a função `createApi` inteira por:

```ts
export function createApi(token: string): Api {
  return async (method, path, { body, query } = {}) => {
    const url = BASE_URL + path + (query ? `?${new URLSearchParams(query)}` : '');
    let res: Response;
    let texto: string;
    try {
      res = await fetch(url, {
        method,
        headers: { 'x-api-key': API_KEY, 'x-integration-key': token, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      texto = await res.text();
    } catch (e) {
      throw new ApiError(0, `Não foi possível falar com a API do Financeiro Plus: ${e instanceof Error ? e.message : String(e)}`);
    }
    let json: any;
    try {
      json = texto ? JSON.parse(texto) : undefined;
    } catch {
      json = undefined;
    }
    if (res.ok) {
      // Os select da API fazem response.json(undefined) quando o ID não existe
      if (!texto) throw new ApiError(res.status, 'Registro não encontrado');
      return json ?? texto;
    }
    throw new ApiError(res.status, traduzir(res.status, json, texto));
  };
}

function traduzir(status: number, json: any, texto: string): string {
  if (status === 401) return TOKEN_INVALIDO;
  if (status === 403 && json?.erro === 'Escopo insuficiente') return SOMENTE_LEITURA;
  // Ordem: mensagem → erro (só se string; o 400 manda erro: true) → message (API Gateway) → texto bruto
  const mensagem =
    [json?.mensagem, json?.erro, json?.message].find((m) => typeof m === 'string') ?? (texto.slice(0, 300) || 'resposta vazia');
  if (status === 400 || status === 403 || status === 429) return mensagem;
  if (status === 500) return `Erro 500 da API: ${mensagem}${json?.codigo ? ` (código ${json.codigo})` : ''}`;
  return `Erro ${status} da API: ${mensagem}`;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run test/api.test.ts`
Expected: PASS (20 testes).

- [ ] **Step 5: Conferir os tipos**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 6: Commit**

```bash
git add src/api.ts test/api.test.ts
git commit -m "feat: tradução dos erros da API para mensagens em português

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Chunk 2: Base das tools, servidor e lançamentos

### Task 4: Base das tools, `createServer` e `listagem`

**Files:**
- Create: `src/tools/comum.ts`, `src/tools/listagem.ts`, `src/server.ts`, `test/cliente.ts`, `test/listagem.test.ts`

- [ ] **Step 1: Criar os ajudantes de cliente dos testes** (`test/cliente.ts`)

```ts
import { expect } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { chamada, mockFetch, TOKEN } from './fetch.js';

export async function conectar() {
  const [transporteCliente, transporteServidor] = InMemoryTransport.createLinkedPair();
  await createServer(TOKEN).connect(transporteServidor);
  const client = new Client({ name: 'teste', version: '0.0.0' });
  await client.connect(transporteCliente);
  return client;
}

export const texto = (r: Awaited<ReturnType<Client['callTool']>>) => (r.content as Array<{ text: string }>)[0].text;

export const sem = (obj: Record<string, unknown>, campo: string) => {
  const { [campo]: _, ...resto } = obj;
  return resto;
};

export type Caso = {
  tool: string;
  args: Record<string, unknown>;
  method: string;
  path: string;
  query?: Record<string, string>;
  body?: unknown;
};

// Entrada válida: chama a rota esperada e devolve o JSON da API compacto como texto
export async function conferirCaso(client: Client, c: Caso) {
  const spy = mockFetch({ body: { ok: true } });
  const r = await client.callTool({ name: c.tool, arguments: c.args });
  expect(r.isError).toBeFalsy();
  expect(texto(r)).toBe('{"ok":true}');
  expect(spy).toHaveBeenCalledTimes(1);
  expect(chamada(spy)).toEqual({ method: c.method, path: c.path, query: c.query ?? {}, body: c.body });
}

// Entrada inválida: isError sem chamar a API; devolve o texto do erro
export async function conferirRecusa(client: Client, tool: string, args: Record<string, unknown>) {
  const spy = mockFetch();
  const r = await client.callTool({ name: tool, arguments: args });
  expect(r.isError).toBe(true);
  expect(spy).not.toHaveBeenCalled();
  return texto(r);
}
```

- [ ] **Step 2: Escrever o teste que falha** (`test/listagem.test.ts`)

```ts
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { conectar, conferirCaso, conferirRecusa, texto } from './cliente.js';
import { mockFetch } from './fetch.js';

let client: Client;
beforeAll(async () => {
  client = await conectar();
});
afterEach(() => vi.restoreAllMocks());

it.each(['lancamentotipo', 'lancamentostatus', 'parcela', 'pessoatipo', 'contabancaria', 'centrocusto', 'receita'])(
  'listagem %s chama GET /listagem com ativo=1',
  (action) => conferirCaso(client, { tool: 'listagem', args: { action }, method: 'GET', path: '/listagem', query: { action, ativo: '1' } }),
);

it('listagem recusa action fora da lista', async () => {
  expect(await conferirRecusa(client, 'listagem', { action: 'usuario' })).toContain('Input validation error');
});

it('erro da API vira isError com a mensagem traduzida', async () => {
  mockFetch({ status: 401 });
  const r = await client.callTool({ name: 'listagem', arguments: { action: 'parcela' } });
  expect(r.isError).toBe(true);
  expect(texto(r)).toBe('Token inválido, revogado ou expirado. Gere outro na tela Tokens de Integração do Financeiro Plus.');
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run test/listagem.test.ts`
Expected: FAIL — `Failed to load url ../src/server.js`.

- [ ] **Step 4: Implementação mínima — `src/tools/comum.ts`**

```ts
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z, type ZodRawShape } from 'zod';
import type { Api } from '../api.js';

export type Tool = {
  nome: string;
  descricao: string;
  shape: ZodRawShape;
  anotacoes: ToolAnnotations;
  // args já validados pelo SDK contra o shape; erros lançados viram isError com a mensagem
  executar: (api: Api, args: Record<string, any>) => Promise<unknown>;
};

// Explícitas em toda tool: o padrão do SDK é destructiveHint: true e openWorldHint: true
export const LEITURA: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
export const ESCRITA: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
export const EXCLUSAO: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

export const id = z.number().int().min(1);
export const data = z.iso.date(); // AAAA-MM-DD e data existente (recusa 2026-13-45)
export const pagina = {
  paginaAtual: z.number().int().min(1).optional(),
  itensPorPagina: z.number().int().min(1).max(200).optional(),
};

// A API troca as duas datas pelo mês corrente quando falta uma, sem avisar
export function datasJuntas(a: Record<string, any>) {
  if (!a.vencimentoDe !== !a.vencimentoAte) {
    throw new Error('Informe vencimentoDe e vencimentoAte juntos, ou nenhum dos dois (sem datas: mês corrente).');
  }
}

export function registrar(server: McpServer, api: Api, tools: Tool[]) {
  for (const t of tools) {
    server.registerTool(t.nome, { description: t.descricao, inputSchema: t.shape, annotations: t.anotacoes }, async (args) => ({
      content: [{ type: 'text' as const, text: JSON.stringify(await t.executar(api, args)) }],
    }));
  }
}
```

- [ ] **Step 5: Implementação mínima — `src/tools/listagem.ts`**

```ts
import { z } from 'zod';
import { LEITURA, type Tool } from './comum.js';

export const listagem: Tool[] = [
  {
    nome: 'listagem',
    descricao:
      'Lista os itens ativos de referência (ID e nome): tipos e status de lançamento, parcelas, tipos de pessoa, contas bancárias, centros de custo e receitas. Use para descobrir IDs.',
    shape: { action: z.enum(['lancamentotipo', 'lancamentostatus', 'parcela', 'pessoatipo', 'contabancaria', 'centrocusto', 'receita']) },
    anotacoes: LEITURA,
    executar: (api, a) => api('GET', '/listagem', { query: { action: a.action, ativo: '1' } }),
  },
];
```

- [ ] **Step 6: Implementação mínima — `src/server.ts`**

```ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createApi } from './api.js';
import { registrar } from './tools/comum.js';
import { listagem } from './tools/listagem.js';

export function createServer(token: string): McpServer {
  const server = new McpServer({ name: 'financeiroplus-mcp', version: '0.1.0' });
  registrar(server, createApi(token), [...listagem]);
  return server;
}
```

- [ ] **Step 7: Rodar e ver passar**

Run: `npx vitest run test/listagem.test.ts && npx tsc --noEmit`
Expected: PASS (9 testes) e `tsc` sem erros.

- [ ] **Step 8: Commit**

```bash
git add src/tools/comum.ts src/tools/listagem.ts src/server.ts test/cliente.ts test/listagem.test.ts
git commit -m "feat: base das tools, createServer e tool listagem

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 5: Lançamentos: listar, obter, criar, atualizar, baixar, excluir

**Files:**
- Create: `src/tools/lancamentos.ts`, `test/lancamentos.test.ts`
- Modify: `src/server.ts`

- [ ] **Step 1: Escrever o teste que falha** (`test/lancamentos.test.ts`)

```ts
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { conectar, conferirCaso, conferirRecusa, sem, type Caso } from './cliente.js';

let client: Client;
beforeAll(async () => {
  client = await conectar();
});
afterEach(() => vi.restoreAllMocks());

const criar = {
  lancamentoTipoId: 1,
  lancamentoStatusId: 1,
  contaBancariaId: 3,
  planoContaId: 4,
  descricao: 'Aluguel',
  valor: 1500,
  dataVencimento: '2026-12-10',
};
const atualizar = { lancamentoId: 10, lancamentoTipoId: 1, lancamentoStatusId: 2, dataVencimento: '2026-12-10' };
const listar = {
  vencimentoDe: '2026-12-01',
  vencimentoAte: '2026-12-31',
  lancamentoTipoId: 1,
  lancamentoStatusId: 1,
  contaBancariaId: 3,
  planoContaId: 4,
  centroCustoId: 5,
  receitaId: 6,
  apenasCartao: false,
  paginaAtual: 2,
  itensPorPagina: 100,
};
const criarCompleto = { ...criar, centroCustoId: 7, receitaId: 8, parcelaId: 2, quantidadeParcelas: 3, observacao: 'Contrato' };
const atualizarCompleto = { ...atualizar, contaBancariaId: 3, planoContaId: 4, descricao: 'Aluguel dez', valor: 99.9, centroCustoId: null, receitaId: null, observacao: null };

const casos: Caso[] = [
  { tool: 'lancamento_listar', args: listar, method: 'POST', path: '/lancamento/pesquisar', body: listar },
  { tool: 'lancamento_listar', args: {}, method: 'POST', path: '/lancamento/pesquisar', body: {} },
  { tool: 'lancamento_obter', args: { lancamentoId: 10 }, method: 'GET', path: '/lancamento/10' },
  { tool: 'lancamento_criar', args: criar, method: 'POST', path: '/lancamento', body: criar },
  { tool: 'lancamento_criar', args: criarCompleto, method: 'POST', path: '/lancamento', body: criarCompleto },
  { tool: 'lancamento_atualizar', args: atualizar, method: 'PUT', path: '/lancamento', body: atualizar },
  { tool: 'lancamento_atualizar', args: atualizarCompleto, method: 'PUT', path: '/lancamento', body: atualizarCompleto },
  { tool: 'lancamento_baixar', args: { lancamentoId: 10 }, method: 'GET', path: '/lancamento/baixar/10' },
  { tool: 'lancamento_excluir', args: { lancamentoId: 10 }, method: 'DELETE', path: '/lancamento/10' },
];

it.each(casos.map((c) => [c.tool, c] as const))('%s chama a rota esperada', (_t, c) => conferirCaso(client, c));

const recusas: Array<[string, Record<string, unknown>]> = [
  ['lancamento_listar', { lancamentoTipoId: 0 }],
  ['lancamento_listar', { itensPorPagina: 201 }],
  ['lancamento_listar', { vencimentoDe: '01/12/2026', vencimentoAte: '2026-12-31' }],
  ['lancamento_obter', {}],
  ['lancamento_obter', { lancamentoId: -1 }],
  ['lancamento_criar', sem(criar, 'lancamentoTipoId')],
  ['lancamento_criar', sem(criar, 'lancamentoStatusId')],
  ['lancamento_criar', sem(criar, 'contaBancariaId')],
  ['lancamento_criar', sem(criar, 'planoContaId')],
  ['lancamento_criar', sem(criar, 'descricao')],
  ['lancamento_criar', sem(criar, 'valor')],
  ['lancamento_criar', sem(criar, 'dataVencimento')],
  ['lancamento_criar', { ...criar, valor: 0 }],
  ['lancamento_criar', { ...criar, valor: -5 }],
  ['lancamento_criar', { ...criar, descricao: '' }],
  ['lancamento_criar', { ...criar, descricao: 'x'.repeat(151) }],
  ['lancamento_criar', { ...criar, quantidadeParcelas: 0 }],
  ['lancamento_criar', { ...criar, observacao: 'x'.repeat(501) }],
  ['lancamento_criar', { ...criar, dataVencimento: '10/12/2026' }],
  ['lancamento_criar', { ...criar, dataVencimento: '2026-13-45' }],
  ['lancamento_atualizar', sem(atualizar, 'lancamentoId')],
  ['lancamento_atualizar', sem(atualizar, 'lancamentoTipoId')],
  ['lancamento_atualizar', sem(atualizar, 'lancamentoStatusId')],
  ['lancamento_atualizar', sem(atualizar, 'dataVencimento')],
  ['lancamento_atualizar', { ...atualizar, contaBancariaId: null }],
  ['lancamento_atualizar', { ...atualizar, planoContaId: null }],
  ['lancamento_atualizar', { ...atualizar, descricao: null }],
  ['lancamento_atualizar', { ...atualizar, valor: null }],
  ['lancamento_atualizar', { ...atualizar, valor: 0 }],
  ['lancamento_baixar', { lancamentoId: 0 }],
  ['lancamento_excluir', {}],
];

it.each(recusas)('%s recusa %j sem chamar a API', async (tool, args) => {
  expect(await conferirRecusa(client, tool, args)).toContain('Input validation error');
});

it.each([{ vencimentoDe: '2026-12-01' }, { vencimentoAte: '2026-12-31' }])(
  'lancamento_listar com uma só data (%j) devolve isError sem chamar a API',
  async (args) => {
    expect(await conferirRecusa(client, 'lancamento_listar', args)).toContain('juntos');
  },
);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/lancamentos.test.ts`
Expected: FAIL — os casos devolvem `isError` com `Tool lancamento_listar not found` (e afins); as recusas por validação falham porque o texto é "not found", não "Input validation error".

- [ ] **Step 3: Implementação mínima — `src/tools/lancamentos.ts`**

```ts
import { z } from 'zod';
import { data, datasJuntas, ESCRITA, EXCLUSAO, id, LEITURA, pagina, type Tool } from './comum.js';

const IDS =
  'IDs de tipo e status: use `listagem` com action=lancamentotipo/lancamentostatus; contas, planos, centros de custo e receitas: use os `*_listar`.';
const PERIODO = 'Período de até 120 dias. Informe as duas datas ou nenhuma (sem datas: mês corrente).';

const descricao = z.string().min(1).max(150);
const valor = z.number().positive();
const observacao = z.string().max(500);

export const lancamentos: Tool[] = [
  {
    nome: 'lancamento_listar',
    descricao: `Lista lançamentos (pagamentos e recebimentos) com filtros, paginado. ${PERIODO}`,
    shape: {
      vencimentoDe: data.optional(),
      vencimentoAte: data.optional(),
      lancamentoTipoId: id.optional(),
      lancamentoStatusId: id.optional(),
      contaBancariaId: id.optional(),
      planoContaId: id.optional(),
      centroCustoId: id.optional(),
      receitaId: id.optional(),
      apenasCartao: z.boolean().optional(),
      ...pagina,
    },
    anotacoes: LEITURA,
    executar: async (api, a) => {
      datasJuntas(a);
      return api('POST', '/lancamento/pesquisar', { body: a });
    },
  },
  {
    nome: 'lancamento_obter',
    descricao: 'Busca um lançamento pelo ID (de `lancamento_listar`), com status, conta, plano, valor e vencimento.',
    shape: { lancamentoId: id },
    anotacoes: LEITURA,
    executar: (api, a) => api('GET', `/lancamento/${a.lancamentoId}`),
  },
  {
    nome: 'lancamento_criar',
    descricao: `Cria um pagamento ou recebimento. \`valor\` é o de **cada parcela**: com \`quantidadeParcelas\` > 1, a API grava o mesmo valor em todas (e exige \`parcelaId\`, de \`listagem\` action=parcela). ${IDS}`,
    shape: {
      lancamentoTipoId: id,
      lancamentoStatusId: id,
      contaBancariaId: id,
      planoContaId: id,
      descricao,
      valor,
      dataVencimento: data,
      centroCustoId: id.optional(),
      receitaId: id.optional(),
      parcelaId: id.optional(),
      quantidadeParcelas: z.number().int().min(1).optional(),
      observacao: observacao.optional(),
    },
    anotacoes: ESCRITA,
    executar: (api, a) => api('POST', '/lancamento', { body: a }),
  },
  {
    nome: 'lancamento_atualizar',
    descricao: `Exige \`lancamentoId\`, \`lancamentoTipoId\`, \`lancamentoStatusId\` e \`dataVencimento\` (o \`updateSchema\` da API pede o tipo, embora não o grave). Campo omitido mantém o valor; \`null\` limpa centro de custo, receita e observação. Em lançamento de fatura de cartão, a API só altera conta, status, plano e data, e a data tem de ficar no mesmo mês. ${IDS}`,
    shape: {
      lancamentoId: id,
      lancamentoTipoId: id,
      lancamentoStatusId: id,
      dataVencimento: data,
      contaBancariaId: id.optional(),
      planoContaId: id.optional(),
      descricao: descricao.optional(),
      valor: valor.optional(),
      centroCustoId: id.nullable().optional(),
      receitaId: id.nullable().optional(),
      observacao: observacao.nullable().optional(),
    },
    anotacoes: ESCRITA,
    executar: (api, a) => api('PUT', '/lancamento', { body: a }),
  },
  {
    nome: 'lancamento_baixar',
    descricao:
      '**Alterna** o status entre Pago e Não Pago (não é idempotente: chamar duas vezes desfaz). Confira o status com `lancamento_obter` antes. Para marcar como pago sem esse risco, use `lancamento_atualizar` com `lancamentoStatusId: 2`.',
    shape: { lancamentoId: id },
    anotacoes: { ...ESCRITA, idempotentHint: false },
    executar: (api, a) => api('GET', `/lancamento/baixar/${a.lancamentoId}`),
  },
  {
    nome: 'lancamento_excluir',
    descricao: 'Exclui um lançamento pelo ID. Para lançamentos de fatura de cartão, use `cartao_compra_excluir`.',
    shape: { lancamentoId: id },
    anotacoes: EXCLUSAO,
    executar: (api, a) => api('DELETE', `/lancamento/${a.lancamentoId}`),
  },
];
```

- [ ] **Step 4: Registrar no servidor** — em `src/server.ts`, acrescentar o import e o spread:

```ts
import { lancamentos } from './tools/lancamentos.js';
```

```ts
  registrar(server, createApi(token), [...lancamentos, ...listagem]);
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run test/lancamentos.test.ts && npx tsc --noEmit`
Expected: PASS (42 testes) e `tsc` sem erros.

- [ ] **Step 6: Commit**

```bash
git add src/tools/lancamentos.ts src/server.ts test/lancamentos.test.ts
git commit -m "feat: tools de lançamentos (listar, obter, criar, atualizar, baixar, excluir)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 6: Transferência e extrato

**Files:**
- Modify: `src/tools/lancamentos.ts`, `test/lancamentos.test.ts`

- [ ] **Step 1: Escrever o teste que falha** (acrescentar ao fim de `test/lancamentos.test.ts`)

```ts
const transferencia = {
  dataTransferencia: '2026-12-05',
  valor: 200,
  lancamentoStatusIdOrigem: 2,
  lancamentoStatusIdDestino: 2,
  contaBancariaIdOrigem: 1,
  contaBancariaIdDestino: 2,
  planoContaIdOrigem: 5,
  planoContaIdDestino: 6,
};
const extrato = { contaBancariaId: 3, vencimentoDe: '2026-12-01', vencimentoAte: '2026-12-31' };

it.each([
  { tool: 'transferencia_criar', args: transferencia, method: 'POST', path: '/lancamento/transferencia', body: transferencia },
  {
    tool: 'transferencia_criar',
    args: { ...transferencia, descricao: 'Reserva' },
    method: 'POST',
    path: '/lancamento/transferencia',
    body: { ...transferencia, descricao: 'Reserva' },
  },
  { tool: 'extrato', args: extrato, method: 'POST', path: '/lancamento/extrato', body: extrato },
  { tool: 'extrato', args: {}, method: 'POST', path: '/lancamento/extrato', body: {} },
].map((c) => [c.tool, c] as const))('%s chama a rota esperada', (_t, c) => conferirCaso(client, c));

it.each([
  ...[
    'dataTransferencia',
    'valor',
    'lancamentoStatusIdOrigem',
    'lancamentoStatusIdDestino',
    'contaBancariaIdOrigem',
    'contaBancariaIdDestino',
    'planoContaIdOrigem',
    'planoContaIdDestino',
  ].map((campo) => ['transferencia_criar', sem(transferencia, campo)] as [string, Record<string, unknown>]),
  ['transferencia_criar', { ...transferencia, valor: 0 }],
  ['transferencia_criar', { ...transferencia, valor: -1 }],
  ['transferencia_criar', { ...transferencia, descricao: 'x'.repeat(151) }],
  ['extrato', { contaBancariaId: 0 }],
] as Array<[string, Record<string, unknown>]>)('%s recusa %j sem chamar a API', async (tool, args) => {
  expect(await conferirRecusa(client, tool, args)).toContain('Input validation error');
});

it.each([{ vencimentoDe: '2026-12-01' }, { vencimentoAte: '2026-12-31' }])(
  'extrato com uma só data (%j) devolve isError sem chamar a API',
  async (args) => {
    expect(await conferirRecusa(client, 'extrato', args)).toContain('juntos');
  },
);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/lancamentos.test.ts`
Expected: FAIL — `Tool transferencia_criar not found` / `Tool extrato not found` nos casos novos.

- [ ] **Step 3: Implementação mínima** — acrescentar ao fim do array `lancamentos` em `src/tools/lancamentos.ts` (antes do `];`):

```ts
  {
    nome: 'transferencia_criar',
    descricao:
      'Transfere entre duas contas bancárias diferentes: cria a saída na origem e a entrada no destino. Contas e planos de origem e destino são obrigatórios. IDs de status: `listagem` action=lancamentostatus.',
    shape: {
      dataTransferencia: data,
      valor,
      lancamentoStatusIdOrigem: id,
      lancamentoStatusIdDestino: id,
      contaBancariaIdOrigem: id,
      contaBancariaIdDestino: id,
      planoContaIdOrigem: id,
      planoContaIdDestino: id,
      descricao: z.string().max(150).optional(),
    },
    anotacoes: ESCRITA,
    executar: (api, a) => api('POST', '/lancamento/transferencia', { body: a }),
  },
  {
    nome: 'extrato',
    descricao: `Extrato com saldo inicial, saldo final e lançamentos, de uma conta (\`contaBancariaId\`) ou de todas. ${PERIODO}`,
    shape: { contaBancariaId: id.optional(), vencimentoDe: data.optional(), vencimentoAte: data.optional() },
    anotacoes: LEITURA,
    executar: async (api, a) => {
      datasJuntas(a);
      return api('POST', '/lancamento/extrato', { body: a });
    },
  },
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run test/lancamentos.test.ts && npx tsc --noEmit`
Expected: PASS (60 testes) e `tsc` sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/tools/lancamentos.ts test/lancamentos.test.ts
git commit -m "feat: tools transferencia_criar e extrato

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Chunk 3: Cartão e cadastros

### Task 7: Cartão e compras no cartão

**Files:**
- Create: `src/tools/cartao.ts`, `test/cartao.test.ts`
- Modify: `src/server.ts`

- [ ] **Step 1: Escrever o teste que falha** (`test/cartao.test.ts`)

```ts
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { conectar, conferirCaso, conferirRecusa, sem, texto, type Caso } from './cliente.js';
import { chamada, mockFetch } from './fetch.js';

let client: Client;
beforeAll(async () => {
  client = await conectar();
});
afterEach(() => vi.restoreAllMocks());

const compra = { cartaoCreditoId: 2, descricao: 'Notebook', valor: 3000, dataCompra: '2026-12-03', quantidadeParcelas: 10 };
const edicao = { cartaoCreditoLancamentoId: 5, descricao: 'Notebook', valor: 300, dataCompra: '2026-12-03' };

const casos: Caso[] = [
  { tool: 'cartao_listar', args: {}, method: 'GET', path: '/cartaoCredito' },
  { tool: 'cartao_obter', args: { cartaoCreditoId: 2 }, method: 'GET', path: '/cartaoCredito/2' },
  { tool: 'cartao_compra_listar', args: {}, method: 'POST', path: '/cartaoCreditoLancamento/pesquisar', body: {} },
  {
    tool: 'cartao_compra_listar',
    args: { cartaoCreditoId: 2, lancamentoId: 9, paginaAtual: 1, itensPorPagina: 20 },
    method: 'POST',
    path: '/cartaoCreditoLancamento/pesquisar',
    body: { cartaoCreditoId: 2, lancamentoId: 9, paginaAtual: 1, itensPorPagina: 20 },
  },
  { tool: 'cartao_compra_obter', args: { cartaoCreditoLancamentoId: 5 }, method: 'GET', path: '/cartaoCreditoLancamento/5' },
  { tool: 'cartao_compra_criar', args: compra, method: 'POST', path: '/cartaoCreditoLancamento', body: compra },
  {
    tool: 'cartao_compra_vincular_fatura',
    args: { cartaoCreditoLancamentoId: 5, direcao: 'proxima' },
    method: 'PUT',
    path: '/cartaoCreditoLancamento/vincularFatura',
    body: { cartaoCreditoLancamentoId: 5, direcao: 'proxima' },
  },
  {
    tool: 'cartao_compra_vincular_fatura',
    args: { cartaoCreditoLancamentoId: 5, direcao: 'anterior', escopo: 'seguintes' },
    method: 'PUT',
    path: '/cartaoCreditoLancamento/vincularFatura',
    body: { cartaoCreditoLancamentoId: 5, direcao: 'anterior', escopo: 'seguintes' },
  },
  {
    tool: 'cartao_compra_excluir',
    args: { cartaoCreditoLancamentoId: 5 },
    method: 'DELETE',
    path: '/cartaoCreditoLancamento/5',
    query: { escopo: 'unica' },
  },
  {
    tool: 'cartao_compra_excluir',
    args: { cartaoCreditoLancamentoId: 5, escopo: 'todas' },
    method: 'DELETE',
    path: '/cartaoCreditoLancamento/5',
    query: { escopo: 'todas' },
  },
];

it.each(casos.map((c) => [c.tool, c] as const))('%s chama a rota esperada', (_t, c) => conferirCaso(client, c));

const recusas: Array<[string, Record<string, unknown>]> = [
  ['cartao_obter', {}],
  ['cartao_compra_listar', { lancamentoId: 0 }],
  ['cartao_compra_obter', { cartaoCreditoLancamentoId: -2 }],
  ['cartao_compra_criar', sem(compra, 'cartaoCreditoId')],
  ['cartao_compra_criar', sem(compra, 'valor')],
  ['cartao_compra_criar', sem(compra, 'quantidadeParcelas')],
  ['cartao_compra_criar', { ...compra, descricao: 'ab' }],
  ['cartao_compra_criar', { ...compra, quantidadeParcelas: 0 }],
  ['cartao_compra_criar', { ...compra, dataCompra: '2026-12' }],
  ['cartao_compra_atualizar', sem(edicao, 'cartaoCreditoLancamentoId')],
  ['cartao_compra_atualizar', sem(edicao, 'dataCompra')],
  ['cartao_compra_vincular_fatura', { direcao: 'proxima' }],
  ['cartao_compra_vincular_fatura', { cartaoCreditoLancamentoId: 5, direcao: 'lado' }],
  ['cartao_compra_vincular_fatura', { cartaoCreditoLancamentoId: 5, direcao: 'proxima', escopo: 'todas' }],
  ['cartao_compra_excluir', { cartaoCreditoLancamentoId: 0 }],
  ['cartao_compra_excluir', { cartaoCreditoLancamentoId: 5, escopo: 'tudo' }],
];

it.each(recusas)('%s recusa %j sem chamar a API', async (tool, args) => {
  expect(await conferirRecusa(client, tool, args)).toContain('Input validation error');
});

it('cartao_compra_atualizar consulta a parcela e, se for a 1, faz o PUT', async () => {
  const spy = mockFetch({ body: { CartaoCreditoLancamentoId: 5, ParcelaAtual: 1 } }, { body: { mensagem: 'alterado' } });
  const r = await client.callTool({ name: 'cartao_compra_atualizar', arguments: edicao });
  expect(r.isError).toBeFalsy();
  expect(texto(r)).toBe('{"mensagem":"alterado"}');
  expect(spy).toHaveBeenCalledTimes(2);
  expect(chamada(spy, 0)).toEqual({ method: 'GET', path: '/cartaoCreditoLancamento/5', query: {}, body: undefined });
  expect(chamada(spy, 1)).toEqual({ method: 'PUT', path: '/cartaoCreditoLancamento', query: {}, body: edicao });
});

it('cartao_compra_atualizar recusa parcela > 1 sem chamar o PUT', async () => {
  const spy = mockFetch({ body: { CartaoCreditoLancamentoId: 5, ParcelaAtual: 2 } });
  const r = await client.callTool({ name: 'cartao_compra_atualizar', arguments: edicao });
  expect(r.isError).toBe(true);
  expect(texto(r)).toBe(
    'Esta é a parcela 2 de uma compra parcelada; por segurança o MCP só edita a parcela 1 (ou edite pelo Web)',
  );
  expect(spy).toHaveBeenCalledTimes(1);
});

it('cartao_compra_atualizar com GET vazio devolve Registro não encontrado', async () => {
  const spy = mockFetch({ body: undefined });
  const r = await client.callTool({ name: 'cartao_compra_atualizar', arguments: edicao });
  expect(r.isError).toBe(true);
  expect(texto(r)).toBe('Registro não encontrado');
  expect(spy).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/cartao.test.ts`
Expected: FAIL — `Tool cartao_listar not found` (e as demais).

- [ ] **Step 3: Implementação mínima — `src/tools/cartao.ts`**

```ts
import { z } from 'zod';
import { data, ESCRITA, EXCLUSAO, id, LEITURA, pagina, type Tool } from './comum.js';

const descricao = z.string().min(3).max(150);

export const cartao: Tool[] = [
  {
    nome: 'cartao_listar',
    descricao: 'Lista todos os cartões de crédito do usuário (ativos e inativos), com dias de fechamento e vencimento e plano de contas.',
    shape: {},
    anotacoes: LEITURA,
    executar: (api) => api('GET', '/cartaoCredito'),
  },
  {
    nome: 'cartao_obter',
    descricao: 'Busca um cartão de crédito pelo ID (de `cartao_listar`).',
    shape: { cartaoCreditoId: id },
    anotacoes: LEITURA,
    executar: (api, a) => api('GET', `/cartaoCredito/${a.cartaoCreditoId}`),
  },
  {
    nome: 'cartao_compra_listar',
    descricao:
      'Lista compras no cartão, paginado. Filtre por `cartaoCreditoId` (de `cartao_listar`) ou pelo `lancamentoId` da fatura (de `lancamento_listar` com `apenasCartao: true`).',
    shape: { cartaoCreditoId: id.optional(), lancamentoId: id.optional(), ...pagina },
    anotacoes: LEITURA,
    executar: (api, a) => api('POST', '/cartaoCreditoLancamento/pesquisar', { body: a }),
  },
  {
    nome: 'cartao_compra_obter',
    descricao: 'Busca uma parcela de compra no cartão pelo ID (de `cartao_compra_listar`), com `ParcelaAtual` e a fatura vinculada.',
    shape: { cartaoCreditoLancamentoId: id },
    anotacoes: LEITURA,
    executar: (api, a) => api('GET', `/cartaoCreditoLancamento/${a.cartaoCreditoLancamentoId}`),
  },
  {
    nome: 'cartao_compra_criar',
    descricao:
      'Registra uma compra no cartão (`cartaoCreditoId` de `cartao_listar`). `valor` é o **total** da compra; a API divide por `quantidadeParcelas`.',
    shape: { cartaoCreditoId: id, descricao, valor: z.number(), dataCompra: data, quantidadeParcelas: z.number().int().min(1) },
    anotacoes: ESCRITA,
    executar: (api, a) => api('POST', '/cartaoCreditoLancamento', { body: a }),
  },
  {
    nome: 'cartao_compra_atualizar',
    descricao: 'Altera só esta parcela; `valor` é o da parcela. Só edita a parcela 1 de compras parceladas.',
    shape: { cartaoCreditoLancamentoId: id, descricao, valor: z.number(), dataCompra: data },
    anotacoes: ESCRITA,
    executar: async (api, a) => {
      // A API recalcula o vencimento sem o offset da parcela e remaneja parcelas >= 2 (ver "Riscos" na spec)
      const atual = (await api('GET', `/cartaoCreditoLancamento/${a.cartaoCreditoLancamentoId}`)) as { ParcelaAtual?: number | null };
      const parcela = atual.ParcelaAtual ?? 1;
      if (parcela > 1) {
        throw new Error(`Esta é a parcela ${parcela} de uma compra parcelada; por segurança o MCP só edita a parcela 1 (ou edite pelo Web)`);
      }
      return api('PUT', '/cartaoCreditoLancamento', { body: a });
    },
  },
  {
    nome: 'cartao_compra_vincular_fatura',
    descricao:
      'Move a compra para a fatura seguinte (`direcao: proxima`) ou anterior (`anterior`). `escopo`: `unica` (só esta parcela; padrão) ou `seguintes` (esta e as próximas da compra).',
    shape: { cartaoCreditoLancamentoId: id, direcao: z.enum(['proxima', 'anterior']), escopo: z.enum(['unica', 'seguintes']).optional() },
    anotacoes: ESCRITA,
    executar: (api, a) => api('PUT', '/cartaoCreditoLancamento/vincularFatura', { body: a }),
  },
  {
    nome: 'cartao_compra_excluir',
    descricao:
      'Exclui compra no cartão. `escopo`: `unica` (só esta parcela; padrão), `seguintes` (esta e as próximas da compra) ou `todas` (a compra inteira).',
    shape: { cartaoCreditoLancamentoId: id, escopo: z.enum(['unica', 'seguintes', 'todas']).default('unica') },
    anotacoes: EXCLUSAO,
    executar: (api, a) => api('DELETE', `/cartaoCreditoLancamento/${a.cartaoCreditoLancamentoId}`, { query: { escopo: a.escopo } }),
  },
];
```

- [ ] **Step 4: Registrar no servidor** — em `src/server.ts`:

```ts
import { cartao } from './tools/cartao.js';
```

```ts
  registrar(server, createApi(token), [...lancamentos, ...cartao, ...listagem]);
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run test/cartao.test.ts && npx tsc --noEmit`
Expected: PASS (29 testes) e `tsc` sem erros.

- [ ] **Step 6: Commit**

```bash
git add src/tools/cartao.ts src/server.ts test/cartao.test.ts
git commit -m "feat: tools de cartão e compras no cartão (só edita a parcela 1)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 8: Fábrica dos cadastros (21 tools)

**Files:**
- Create: `src/tools/cadastros.ts`, `test/cadastros.test.ts`
- Modify: `src/server.ts`

- [ ] **Step 1: Escrever o teste que falha** (`test/cadastros.test.ts`)

```ts
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { conectar, conferirCaso, conferirRecusa, sem, type Caso } from './cliente.js';

let client: Client;
beforeAll(async () => {
  client = await conectar();
});
afterEach(() => vi.restoreAllMocks());

const pessoa = { pessoaTipoId: 1, nome: 'João Silva', documento: '52998224725', email: '', telefone: '11999998888', descricao: 'Cliente' };
const conta = { nome: 'Nubank', agencia: '0001', conta: '123-4', descricao: 'PJ' };

const recursos = [
  {
    prefixo: 'plano_conta',
    recurso: 'planoConta',
    campoId: 'planoContaId',
    listar: { codigo: '1.2', nome: 'Mor', ativo: true },
    criar: { nome: 'Moradia', planoContaPaiId: 1 },
    atualizar: { nome: 'Moradia', ativo: true },
  },
  {
    prefixo: 'centro_custo',
    recurso: 'centroCusto',
    campoId: 'centroCustoId',
    listar: { nome: 'Jo', email: 'jo@x.com', pessoaTipoId: 1, ativo: false },
    criar: pessoa,
    atualizar: { ...pessoa, documento: null, email: null, telefone: null, descricao: null, ativo: false },
  },
  {
    prefixo: 'receita',
    recurso: 'receita',
    campoId: 'receitaId',
    listar: { nome: 'Sal', pessoaTipoId: 2 },
    criar: { pessoaTipoId: 2, nome: 'Empresa X', email: 'fin@x.com.br' },
    atualizar: { pessoaTipoId: 2, nome: 'Empresa X', ativo: true },
  },
  {
    prefixo: 'conta_bancaria',
    recurso: 'contaBancaria',
    campoId: 'contaBancariaId',
    listar: { nome: 'Nu', agencia: '0001', ativo: true },
    criar: conta,
    atualizar: { ...conta, descricao: null, ativo: true },
  },
];

const casos: Caso[] = [
  ...recursos.flatMap((r): Caso[] => [
    { tool: `${r.prefixo}_listar`, args: {}, method: 'POST', path: `/${r.recurso}/pesquisar`, body: {} },
    {
      tool: `${r.prefixo}_listar`,
      args: { ...r.listar, paginaAtual: 2, itensPorPagina: 10 },
      method: 'POST',
      path: `/${r.recurso}/pesquisar`,
      body: { ...r.listar, paginaAtual: 2, itensPorPagina: 10 },
    },
    { tool: `${r.prefixo}_obter`, args: { [r.campoId]: 7 }, method: 'GET', path: `/${r.recurso}/7` },
    { tool: `${r.prefixo}_criar`, args: r.criar, method: 'POST', path: `/${r.recurso}`, body: r.criar },
    {
      tool: `${r.prefixo}_atualizar`,
      args: { [r.campoId]: 7, ...r.atualizar },
      method: 'PUT',
      path: `/${r.recurso}`,
      body: { [r.campoId]: 7, ...r.atualizar },
    },
    { tool: `${r.prefixo}_excluir`, args: { [r.campoId]: 7 }, method: 'DELETE', path: `/${r.recurso}/7` },
  ]),
  { tool: 'plano_conta_listar_principais', args: {}, method: 'GET', path: '/planoConta/listar/principal' },
  // o pai não muda: campo fora do shape é descartado antes de chamar a API
  {
    tool: 'plano_conta_atualizar',
    args: { planoContaId: 7, nome: 'Moradia', ativo: true, planoContaPaiId: 3 },
    method: 'PUT',
    path: '/planoConta',
    body: { planoContaId: 7, nome: 'Moradia', ativo: true },
  },
];

it.each(casos.map((c) => [c.tool, c] as const))('%s chama a rota esperada', (_t, c) => conferirCaso(client, c));

const recusas: Array<[string, Record<string, unknown>]> = [
  ...recursos.flatMap((r): Array<[string, Record<string, unknown>]> => [
    [`${r.prefixo}_obter`, {}],
    [`${r.prefixo}_excluir`, { [r.campoId]: 0 }],
    [`${r.prefixo}_criar`, {}],
    [`${r.prefixo}_atualizar`, r.atualizar],
    [`${r.prefixo}_atualizar`, sem({ [r.campoId]: 7, ...r.atualizar }, 'ativo')],
    [`${r.prefixo}_atualizar`, sem({ [r.campoId]: 7, ...r.atualizar }, 'nome')],
    [`${r.prefixo}_listar`, { itensPorPagina: 0 }],
  ]),
  ['plano_conta_criar', { nome: 'ab' }],
  ['plano_conta_criar', { nome: 'Moradia', planoContaPaiId: 0 }],
  ['centro_custo_criar', { ...pessoa, pessoaTipoId: 3 }],
  ['centro_custo_criar', sem(pessoa, 'pessoaTipoId')],
  ['centro_custo_criar', { ...pessoa, telefone: '119999' }],
  ['receita_criar', { ...pessoa, email: 'nao-e-email' }],
  ['receita_criar', { ...pessoa, descricao: 'x'.repeat(301) }],
  ['receita_listar', { pessoaTipoId: 3 }],
  ['conta_bancaria_criar', { ...conta, agencia: '' }],
  ['conta_bancaria_criar', { ...conta, nome: 'x'.repeat(101) }],
  ['conta_bancaria_criar', sem(conta, 'conta')],
  ['conta_bancaria_atualizar', { contaBancariaId: 7, ...conta, conta: 'x'.repeat(21), ativo: true }],
];

it.each(recusas)('%s recusa %j sem chamar a API', async (tool, args) => {
  expect(await conferirRecusa(client, tool, args)).toContain('Input validation error');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/cadastros.test.ts`
Expected: FAIL — `Tool plano_conta_listar not found` (e as demais).

- [ ] **Step 3: Implementação mínima — `src/tools/cadastros.ts`**

```ts
import { z, type ZodRawShape } from 'zod';
import { ESCRITA, EXCLUSAO, id, LEITURA, pagina, type Tool } from './comum.js';

type Cadastro = {
  recurso: string; // rota da API: /planoConta, /centroCusto...
  prefixo: string; // prefixo das tools: plano_conta, centro_custo...
  campoId: string;
  singular: string;
  plural: string;
  insertShape: ZodRawShape;
  updateShape: ZodRawShape; // sem o ID, que a fábrica acrescenta
  pesquisaShape: ZodRawShape;
  notaAtualizar?: string;
};

function cadastro(c: Cadastro): Tool[] {
  const idShape = { [c.campoId]: id };
  const origemId = `ID de \`${c.prefixo}_listar\``;
  return [
    {
      nome: `${c.prefixo}_listar`,
      descricao: `Pesquisa ${c.plural}, paginado. Filtros opcionais.`,
      shape: { ...c.pesquisaShape, ...pagina },
      anotacoes: LEITURA,
      executar: (api, a) => api('POST', `/${c.recurso}/pesquisar`, { body: a }),
    },
    {
      nome: `${c.prefixo}_obter`,
      descricao: `Busca ${c.singular} pelo ${origemId}.`,
      shape: idShape,
      anotacoes: LEITURA,
      executar: (api, a) => api('GET', `/${c.recurso}/${a[c.campoId]}`),
    },
    {
      nome: `${c.prefixo}_criar`,
      descricao: `Cria ${c.singular}.`,
      shape: c.insertShape,
      anotacoes: ESCRITA,
      executar: (api, a) => api('POST', `/${c.recurso}`, { body: a }),
    },
    {
      nome: `${c.prefixo}_atualizar`,
      descricao: `Atualiza ${c.singular}. Exige o ID, todos os campos obrigatórios do cadastro e \`ativo\`.${c.notaAtualizar ? ` ${c.notaAtualizar}` : ''}`,
      shape: { ...idShape, ...c.updateShape },
      anotacoes: ESCRITA,
      executar: (api, a) => api('PUT', `/${c.recurso}`, { body: a }),
    },
    {
      nome: `${c.prefixo}_excluir`,
      descricao: `Exclui ${c.singular} pelo ${origemId}. A API recusa se já foi usado em lançamentos.`,
      shape: idShape,
      anotacoes: EXCLUSAO,
      executar: (api, a) => api('DELETE', `/${c.recurso}/${a[c.campoId]}`),
    },
  ];
}

const nome3 = z.string().min(3);
const pessoaTipoId = z.number().int().min(1).max(2).describe('1 = Pessoa Física, 2 = Pessoa Jurídica');
const email = z.union([z.email(), z.literal('')]);
const telefone = z.string().min(10);
const descricaoPessoa = z.string().max(300);
const documento = z.string().describe('CPF ou CNPJ, conforme pessoaTipoId (a API valida)');

const pessoaInsert = {
  pessoaTipoId,
  nome: nome3,
  documento: documento.optional(),
  email: email.optional(),
  telefone: telefone.optional(),
  descricao: descricaoPessoa.optional(),
};
const pessoaUpdate = {
  pessoaTipoId,
  nome: nome3,
  documento: documento.nullable().optional(),
  email: email.nullable().optional(),
  telefone: telefone.nullable().optional(),
  descricao: descricaoPessoa.nullable().optional(),
  ativo: z.boolean(),
};
const pessoaPesquisa = {
  nome: z.string().optional(),
  email: z.string().optional(),
  pessoaTipoId: pessoaTipoId.optional(),
  ativo: z.boolean().optional(),
};

const contaBase = { nome: z.string().min(3).max(100), agencia: z.string().min(1).max(20), conta: z.string().min(1).max(20) };
const descricaoConta = z.string().max(500);

export const cadastros: Tool[] = [
  ...cadastro({
    recurso: 'planoConta',
    prefixo: 'plano_conta',
    campoId: 'planoContaId',
    singular: 'um plano de contas',
    plural: 'planos de contas',
    insertShape: { nome: nome3, planoContaPaiId: id.optional().describe('Sem pai: plano principal') },
    updateShape: { nome: nome3, ativo: z.boolean() },
    pesquisaShape: { codigo: z.string().optional(), nome: z.string().optional(), ativo: z.boolean().optional() },
    notaAtualizar: 'São só `nome` e `ativo`: o pai não muda.',
  }),
  {
    nome: 'plano_conta_listar_principais',
    descricao: 'Lista os planos de contas principais (sem pai).',
    shape: {},
    anotacoes: LEITURA,
    executar: (api) => api('GET', '/planoConta/listar/principal'),
  },
  ...cadastro({
    recurso: 'centroCusto',
    prefixo: 'centro_custo',
    campoId: 'centroCustoId',
    singular: 'um centro de custo',
    plural: 'centros de custo',
    insertShape: pessoaInsert,
    updateShape: pessoaUpdate,
    pesquisaShape: pessoaPesquisa,
  }),
  ...cadastro({
    recurso: 'receita',
    prefixo: 'receita',
    campoId: 'receitaId',
    singular: 'uma receita (fonte de recebimento)',
    plural: 'receitas (fontes de recebimento)',
    insertShape: pessoaInsert,
    updateShape: pessoaUpdate,
    pesquisaShape: pessoaPesquisa,
  }),
  ...cadastro({
    recurso: 'contaBancaria',
    prefixo: 'conta_bancaria',
    campoId: 'contaBancariaId',
    singular: 'uma conta bancária',
    plural: 'contas bancárias',
    insertShape: { ...contaBase, descricao: descricaoConta.optional() },
    updateShape: { ...contaBase, descricao: descricaoConta.nullable().optional(), ativo: z.boolean() },
    pesquisaShape: { nome: z.string().optional(), agencia: z.string().optional(), ativo: z.boolean().optional() },
  }),
];
```

- [ ] **Step 4: Registrar no servidor** — em `src/server.ts`:

```ts
import { cadastros } from './tools/cadastros.js';
```

```ts
  registrar(server, createApi(token), [...lancamentos, ...cartao, ...cadastros, ...listagem]);
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run test/cadastros.test.ts && npx tsc --noEmit`
Expected: PASS (66 testes) e `tsc` sem erros.

- [ ] **Step 6: Commit**

```bash
git add src/tools/cadastros.ts src/server.ts test/cadastros.test.ts
git commit -m "feat: fábrica dos cadastros (plano de contas, centro de custo, receita, conta bancária)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Chunk 4: Servidor completo, processo, README e verificação final

### Task 9: Contrato do servidor: 38 tools e anotações exatas

**Files:**
- Create: `test/server.test.ts`

Este teste junta as peças das Tasks 4–8. Ele deve falhar se qualquer tool faltar, sobrar ou tiver anotação diferente da spec.

- [ ] **Step 1: Escrever o teste** (`test/server.test.ts`)

```ts
import { beforeAll, expect, it } from 'vitest';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { conectar } from './cliente.js';

const L = { readOnlyHint: true, openWorldHint: false };
const E = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const X = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

const esperado = {
  lancamento_listar: L,
  lancamento_obter: L,
  lancamento_criar: E,
  lancamento_atualizar: E,
  lancamento_baixar: { ...E, idempotentHint: false },
  lancamento_excluir: X,
  transferencia_criar: E,
  extrato: L,
  cartao_listar: L,
  cartao_obter: L,
  cartao_compra_listar: L,
  cartao_compra_obter: L,
  cartao_compra_criar: E,
  cartao_compra_atualizar: E,
  cartao_compra_vincular_fatura: E,
  cartao_compra_excluir: X,
  plano_conta_listar: L,
  plano_conta_obter: L,
  plano_conta_criar: E,
  plano_conta_atualizar: E,
  plano_conta_excluir: X,
  plano_conta_listar_principais: L,
  centro_custo_listar: L,
  centro_custo_obter: L,
  centro_custo_criar: E,
  centro_custo_atualizar: E,
  centro_custo_excluir: X,
  receita_listar: L,
  receita_obter: L,
  receita_criar: E,
  receita_atualizar: E,
  receita_excluir: X,
  conta_bancaria_listar: L,
  conta_bancaria_obter: L,
  conta_bancaria_criar: E,
  conta_bancaria_atualizar: E,
  conta_bancaria_excluir: X,
  listagem: L,
};

let tools: Awaited<ReturnType<Client['listTools']>>['tools'];
beforeAll(async () => {
  tools = (await (await conectar()).listTools()).tools;
});

it('registra exatamente as 38 tools com as anotações da spec', () => {
  expect(tools).toHaveLength(38);
  expect(Object.fromEntries(tools.map((t) => [t.name, t.annotations]))).toEqual(esperado);
});

it('toda tool tem descrição', () => {
  for (const t of tools) expect(t.description, t.name).toBeTruthy();
});

it.each([
  ['lancamento_baixar', 'Alterna'],
  ['lancamento_baixar', 'lancamentoStatusId: 2'],
  ['lancamento_criar', 'cada parcela'],
  ['lancamento_atualizar', 'mesmo mês'],
  ['lancamento_excluir', 'cartao_compra_excluir'],
  ['lancamento_listar', '120 dias'],
  ['extrato', '120 dias'],
  ['cartao_compra_criar', '**total**'],
  ['cartao_compra_atualizar', 'parcela 1'],
  ['cartao_compra_excluir', '`todas`'],
  ['plano_conta_atualizar', 'o pai não muda'],
  ['centro_custo_atualizar', '`ativo`'],
])('descrição de %s menciona %s', (nome, trecho) => {
  expect(tools.find((t) => t.name === nome)?.description).toContain(trecho);
});
```

- [ ] **Step 2: Conferir que o teste pega erro** — em `src/tools/comum.ts`, troque temporariamente `openWorldHint: false` de `EXCLUSAO` por `true`.

Run: `npx vitest run test/server.test.ts`
Expected: FAIL no primeiro teste, com diff apontando as `_excluir`.

- [ ] **Step 3: Desfazer a troca e rodar**

Run: `git checkout src/tools/comum.ts && npx vitest run test/server.test.ts`
Expected: PASS (14 testes). Se falhar, corrija a tool apontada no diff (não o teste: o teste é a spec).

- [ ] **Step 4: Commit**

```bash
git add test/server.test.ts
git commit -m "test: contrato do servidor (38 tools e anotações exatas)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 10: `index.ts` e teste de processo filho

**Files:**
- Create: `test/processo.test.ts`, `src/index.ts`

- [ ] **Step 1: Escrever o teste que falha** (`test/processo.test.ts`)

```ts
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TOKEN } from './fetch.js';

// Usa dist/index.js: o pretest do `npm test` faz o build
const { FINANCEIRO_TOKEN: _ignorado, ...semToken } = process.env;
const rodar = (env: NodeJS.ProcessEnv, input?: string) =>
  spawnSync(process.execPath, ['dist/index.js'], { env, input, encoding: 'utf8', timeout: 15_000 });
const AVISO = 'Defina FINANCEIRO_TOKEN com um token gerado na tela Tokens de Integração do Financeiro Plus';

it.each([
  ['sem token', semToken],
  ['token curto', { ...semToken, FINANCEIRO_TOKEN: 'fin_123' }],
  ['token com maiúsculas', { ...semToken, FINANCEIRO_TOKEN: 'fin_' + 'A'.repeat(64) }],
  ['token sem prefixo', { ...semToken, FINANCEIRO_TOKEN: '0'.repeat(68) }],
])('%s: sai com 1, stdout vazio e aviso no stderr', (_nome, env) => {
  const r = rodar(env);
  expect(r.status).toBe(1);
  expect(r.stdout).toBe('');
  expect(r.stderr).toContain(AVISO);
});

it('com token válido responde ao initialize pelo stdout e nada no stderr', () => {
  const initialize = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'teste', version: '0' } },
  };
  const r = rodar({ ...semToken, FINANCEIRO_TOKEN: TOKEN }, JSON.stringify(initialize) + '\n');
  expect(r.status).toBe(0);
  expect(r.stderr).toBe('');
  expect(JSON.parse(r.stdout.trim().split('\n')[0])).toMatchObject({
    id: 1,
    result: { serverInfo: { name: 'financeiroplus-mcp' }, capabilities: { tools: {} } },
  });
});

it('dist/index.js começa com o shebang', () => {
  expect(readFileSync('dist/index.js', 'utf8').startsWith('#!/usr/bin/env node\n')).toBe(true);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- test/processo.test.ts`
Expected: FAIL — o build passa, mas `dist/index.js` não existe: o processo sai com 1 e stderr `Cannot find module`, sem o `AVISO`; o teste do shebang falha com `ENOENT`.

- [ ] **Step 3: Implementação mínima — `src/index.ts`**

```ts
#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';

// stdout é o canal do protocolo: avisos só no stderr
const token = process.env.FINANCEIRO_TOKEN ?? '';
if (!/^fin_[0-9a-f]{64}$/.test(token)) {
  console.error('Defina FINANCEIRO_TOKEN com um token gerado na tela Tokens de Integração do Financeiro Plus');
  process.exit(1);
}
await createServer(token).connect(new StdioServerTransport());
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -- test/processo.test.ts`
Expected: PASS (6 testes).

- [ ] **Step 5: Commit**

```bash
git add src/index.ts test/processo.test.ts
git commit -m "feat: entrada stdio com validação do FINANCEIRO_TOKEN

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 11: Nenhum `console.log` em `src`

**Files:**
- Create: `test/sem-console-log.test.ts`

- [ ] **Step 1: Escrever o teste** (`test/sem-console-log.test.ts`)

```ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('nenhum arquivo de src usa console.log (stdout é o canal do protocolo)', () => {
  const arquivos = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
  expect(arquivos.length).toBeGreaterThanOrEqual(8);
  const comLog = arquivos.filter((f) => readFileSync(join('src', f), 'utf8').includes('console.log'));
  expect(comLog).toEqual([]);
});
```

- [ ] **Step 2: Conferir que o teste pega erro** — acrescente temporariamente a linha `console.log('x');` ao fim de `src/server.ts`.

Run: `npx vitest run test/sem-console-log.test.ts`
Expected: FAIL — `expected [ 'server.ts' ] to deeply equal []`.

- [ ] **Step 3: Desfazer e rodar**

Run: `git checkout src/server.ts && npx vitest run test/sem-console-log.test.ts`
Expected: PASS (1 teste).

- [ ] **Step 4: Commit**

```bash
git add test/sem-console-log.test.ts
git commit -m "test: proíbe console.log em src

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 12: README completo

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Substituir o `README.md` inteiro por:**

````markdown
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
````

- [ ] **Step 2: Conferir as tools listadas contra o servidor**

Run: `npm run build && node --input-type=module -e "import('./dist/server.js').then(async ({createServer}) => { const s = createServer('fin_' + '0'.repeat(64)); const nomes = Object.keys(s._registeredTools); const readme = (await import('node:fs')).readFileSync('README.md','utf8'); const faltam = nomes.filter(n => !readme.includes('\`' + n + '\`')); console.error(nomes.length, 'tools; faltam no README:', faltam); })"`
Expected: `38 tools; faltam no README: []` (no stderr). Se faltar alguma, acrescente ao README.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: README com token, escopos, instalação e limites

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 13: Verificação final

**Files:** nenhum novo (só correções se algo falhar)

- [ ] **Step 1: Suíte inteira**

Run: `npm test`
Expected: o `pretest` compila sem erros e o Vitest mostra 8 arquivos e 205 testes passando (api 20, listagem 9, lançamentos 60, cartão 29, cadastros 66, servidor 14, processo 6, console.log 1), 0 falhas, 0 pulados.

- [ ] **Step 2: Procurar sobras proibidas**

Run: `grep -rnF -e console.log -e '.only(' -e '.skip(' -e TODO -e COLE_AQUI src test`
Expected: exatamente duas linhas, ambas em `test/sem-console-log.test.ts` (o título do teste e o `includes('console.log')`). Qualquer outra linha é sobra a remover.

- [ ] **Step 3: Conferir o conteúdo do pacote**

Run: `npm pack --dry-run`
Expected: a lista "Tarball Contents" tem só `README.md`, `package.json` e `dist/*.js` + `dist/tools/*.js` (`index`, `server`, `api`, `tools/comum`, `tools/listagem`, `tools/lancamentos`, `tools/cartao`, `tools/cadastros`). Nada de `src/`, `test/`, `docs/`, `tsconfig.json`, `.omc/` ou `node_modules/`. Nome `financeiroplus-mcp`, versão `0.1.0`.

- [ ] **Step 4: Conferir o `bin` empacotado**

Run: `node dist/index.js; echo "saida=$?"`
Expected: stderr com "Defina FINANCEIRO_TOKEN…" e `saida=1` (sem token no ambiente; se houver um `FINANCEIRO_TOKEN` no seu shell, rode com `env -u FINANCEIRO_TOKEN node dist/index.js`).

- [ ] **Step 5: Revisão de código** — despache o `superpowers:code-reviewer` (ou `oh-my-claudecode:code-reviewer`) com a spec e `git diff ff5141a..HEAD`. Corrija os achados reais e rode `npm test` de novo.

- [ ] **Step 6: Estado do git**

Run: `git status --short && git log --oneline ff5141a..HEAD`
Expected: árvore limpa (fora `.omc/`, ignorado) e, além dos commits do plano (`docs: plano de implementação do FinanceiroMCP` e `docs: plano do FinanceiroMCP com ajustes da revisão`), os commits das Tasks 1–12. **Não faça push.**

---

## Chunk 5: Verificação em produção e publicação (cada task EXIGE autorização do usuário)

> Nada desta chunk roda sem um "pode" explícito do usuário **para aquela task**. Aval dado por outro agente não vale. Em cada task, o primeiro passo é **PARAR e pedir autorização**.
>
> O token real nunca entra em arquivo do repositório, em commit, em plano ou em mensagem de chat: o próprio usuário digita o `claude mcp add` no terminal dele.
>
> **Quem chama as tools:** as tools do `financeiro` só existem numa **sessão nova** do Claude Code aberta pelo usuário depois do registro. O agente executor deste plano **não** consegue chamá-las da sessão dele. Nas Tasks 14, 15 e 17, o agente passa ao usuário a lista exata de chamadas (tool + argumentos). O usuário roda essas chamadas na sessão nova e cola os resultados de volta, e o agente confere os resultados contra o "Expected".

### Task 14: Verificação em produção com token Somente leitura

**Files:** nenhum

- [ ] **Step 1: PARAR e pedir autorização** para usar um token real de produção (Somente leitura).

- [ ] **Step 2: Build local**

Run: `npm run build`
Expected: sem erros.

- [ ] **Step 3: O usuário registra o MCP local** (no terminal dele, em `D:\Financeiro`, escopo padrão `local`):

```bash
claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- node D:/Financeiro/FinanceiroMCP/dist/index.js
```

Depois ele abre uma **sessão nova** do Claude Code (as tools só carregam no início da sessão) e confere com `/mcp` que `financeiro` está conectado com 38 tools.

- [ ] **Step 4: Leituras reais**: o usuário roda na sessão nova e cola os resultados aqui. As chamadas são `listagem` com `{ "action": "lancamentotipo" }`, `lancamento_listar` com `{}`, `extrato` com `{}` e `plano_conta_listar` com `{}`.
Expected: JSON com dados reais do usuário em todas. `lancamento_listar` traz `TotalRegistros`/`TotalPaginas`/`Registros`.

- [ ] **Step 5: Escrita com token de leitura**: o usuário roda na sessão nova e cola o resultado. A chamada é `centro_custo_criar` com `{ "pessoaTipoId": 1, "nome": "Teste MCP" }`.
Expected: `isError` com "Este token é somente leitura. Gere um token de Leitura e escrita para alterar dados." e nada criado.

- [ ] **Step 6: Registrar o resultado** na memória do projeto (`D:\Financeiro` → `financeiro-mcp-decisoes.md`): data, o que passou, o que falhou.

### Task 15: Escrita real com token de Leitura e escrita

**Files:** nenhum

- [ ] **Step 1: PARAR e pedir autorização** para escrever em dados reais de produção com um token de Leitura e escrita.

- [ ] **Step 2: O usuário troca o token** (no terminal dele): `claude mcp remove financeiro` e o `claude mcp add` da Task 14 com o token de Leitura e escrita; sessão nova.

- [ ] **Step 3: Ciclo do lançamento de teste**: o usuário roda as chamadas abaixo na sessão nova, uma de cada vez, e cola cada resultado aqui. O agente confere o resultado e informa os IDs para a chamada seguinte.
  1. `listagem` (`lancamentotipo`, `lancamentostatus`, `contabancaria`) e `plano_conta_listar` para escolher IDs;
  2. `lancamento_criar` com descrição "Teste MCP — apagar", valor 1, vencimento hoje, status Não Pago;
  3. `lancamento_listar` com o mês corrente: o lançamento aparece;
  4. `lancamento_baixar` e depois `lancamento_obter`: status Pago;
  5. `lancamento_excluir`; `lancamento_obter` devolve "Lançamento não encontrado!".
Expected: todos os passos como descrito. Se algo falhar no meio, garanta a exclusão do lançamento de teste antes de investigar.

- [ ] **Step 4: Sugerir ao usuário** voltar ao token Somente leitura para o uso do dia a dia, se ele não precisar de escrita.

### Task 16: Licença e push no GitHub

**Files:**
- Create (se o usuário confirmar MIT): `LICENSE`
- Modify (idem): `package.json`

- [ ] **Step 1: PARAR e pedir autorização** para (a) confirmar a licença MIT e (b) fazer push para `https://github.com/danielmetta/financeiro-mcp`.

- [ ] **Step 2: Se confirmada a MIT**, criar `LICENSE` com o texto MIT padrão (ano 2026, titular informado pelo usuário) e acrescentar `"license": "MIT",` ao `package.json` logo após `"description"`. Se for outra licença, use a escolhida.

Run: `npm test`
Expected: tudo passando.

```bash
git add LICENSE package.json
git commit -m "chore: licença MIT

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 3: Conferir que nada sensível vai junto**

Run: `git log -p ff5141a..HEAD | grep -nE "fin_[0-9a-f]{64}" | grep -v "0\{64\}\|f\{64\}" || echo SEM_TOKEN_REAL`
Expected: `SEM_TOKEN_REAL`. (A `x-api-key` em `src/api.ts` é pública por decisão da spec.)

- [ ] **Step 4: Push**

Run: `gh repo view danielmetta/financeiro-mcp --json name,isEmpty`
Expected: o repositório existe. Se não existir, PARE e pergunte ao usuário se deve criá-lo (`gh repo create danielmetta/financeiro-mcp --public --source . --remote origin`).

Run: `git push -u origin main`
Expected: `main` publicada no GitHub.

### Task 17: Publicação no npm e troca para `npx`

**Files:** nenhum

- [ ] **Step 1: PARAR e pedir autorização** para publicar `financeiroplus-mcp@0.1.0` no npm público com a conta do usuário. Antes, confira que a licença já foi decidida na Task 16 (`grep '"license"' package.json` mostra a licença, e há um arquivo `LICENSE`). Se não foi, decida agora com o usuário e faça o Step 2 da Task 16 (commit incluso) antes de seguir.

- [ ] **Step 2: Pré-checagens**

Run: `npm whoami && npm view financeiroplus-mcp version`
Expected: o usuário logado; o `view` dá `E404` (nome ainda livre). Se o nome estiver ocupado, PARE e pergunte.

- [ ] **Step 3: Publicar**

Run: `npm publish --access public`
Expected: o `prepublishOnly` roda build e testes e o pacote sai como `+ financeiroplus-mcp@0.1.0`. Se o npm pedir OTP, o usuário informa.

- [ ] **Step 4: O usuário troca o registro para o pacote publicado** (no terminal dele):

```bash
claude mcp remove financeiro
claude mcp add financeiro -e FINANCEIRO_TOKEN=fin_... -- cmd /c npx -y financeiroplus-mcp
```

Depois ele abre uma sessão nova do Claude Code, roda as quatro leituras do Step 4 da Task 14 e cola os resultados aqui.
Expected: mesmos resultados da Task 14.

### Task 18: Remover o MCP antigo `api-financeiro`

**Files:**
- Modify: `D:\Financeiro\.mcp.json` (fora deste repositório)

- [ ] **Step 1: PARAR e pedir autorização** para remover a entrada `api-financeiro` de `D:\Financeiro\.mcp.json`, depois que o usuário confirmar que o novo MCP atende.

- [ ] **Step 2: Remover**

Run (em `D:\Financeiro`): `claude mcp remove api-financeiro -s project`
Expected: a entrada some de `D:\Financeiro\.mcp.json`; as outras entradas do arquivo continuam lá (confira com `cat D:/Financeiro/.mcp.json`).

- [ ] **Step 3: Recomendar ao usuário** trocar a senha que está escrita em `D:/Financeiro/api-financeiro/server.py` (ela trafegou por `http://`) e decidir se apaga a pasta `api-financeiro`.

- [ ] **Step 4: Atualizar a memória do projeto** (`financeiro-mcp-decisoes.md`): publicado no npm, MCP antigo removido, data.
