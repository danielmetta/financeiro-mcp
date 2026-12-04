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
  ['cartao_compra_criar', sem(compra, 'descricao')],
  ['cartao_compra_criar', sem(compra, 'dataCompra')],
  ['cartao_compra_criar', sem(compra, 'quantidadeParcelas')],
  ['cartao_compra_criar', { ...compra, descricao: 'ab' }],
  ['cartao_compra_criar', { ...compra, quantidadeParcelas: 0 }],
  ['cartao_compra_criar', { ...compra, dataCompra: '2026-12' }],
  ['cartao_compra_atualizar', sem(edicao, 'cartaoCreditoLancamentoId')],
  ['cartao_compra_atualizar', sem(edicao, 'dataCompra')],
  ['cartao_compra_atualizar', sem(edicao, 'valor')],
  ['cartao_compra_atualizar', sem(edicao, 'descricao')],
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

it('cartao_compra_atualizar trata ParcelaAtual nula como parcela 1 e faz o PUT', async () => {
  const spy = mockFetch({ body: { CartaoCreditoLancamentoId: 5, ParcelaAtual: null } }, { body: { mensagem: 'alterado' } });
  const r = await client.callTool({ name: 'cartao_compra_atualizar', arguments: edicao });
  expect(r.isError).toBeFalsy();
  expect(spy).toHaveBeenCalledTimes(2);
  expect(chamada(spy, 0).method).toBe('GET');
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
  expect(chamada(spy, 0).method).toBe('GET');
  expect(spy).toHaveBeenCalledTimes(1);
});
