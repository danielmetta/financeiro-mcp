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
