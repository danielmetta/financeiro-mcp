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
