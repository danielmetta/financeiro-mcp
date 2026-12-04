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
