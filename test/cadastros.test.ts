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
    obrigCriar: ['nome'],
    obrigAtualizar: ['nome', 'ativo'],
  },
  {
    prefixo: 'centro_custo',
    recurso: 'centroCusto',
    campoId: 'centroCustoId',
    listar: { nome: 'Jo', email: 'jo@x.com', pessoaTipoId: 1, ativo: false },
    criar: pessoa,
    atualizar: { ...pessoa, documento: null, email: null, telefone: null, descricao: null, ativo: false },
    obrigCriar: ['nome', 'pessoaTipoId'],
    obrigAtualizar: ['nome', 'pessoaTipoId', 'ativo'],
  },
  {
    prefixo: 'receita',
    recurso: 'receita',
    campoId: 'receitaId',
    listar: { nome: 'Sal', pessoaTipoId: 2 },
    criar: { pessoaTipoId: 2, nome: 'Empresa X', email: 'fin@x.com.br' },
    atualizar: { pessoaTipoId: 2, nome: 'Empresa X', ativo: true },
    obrigCriar: ['nome', 'pessoaTipoId'],
    obrigAtualizar: ['nome', 'pessoaTipoId', 'ativo'],
  },
  {
    prefixo: 'conta_bancaria',
    recurso: 'contaBancaria',
    campoId: 'contaBancariaId',
    listar: { nome: 'Nu', agencia: '0001', ativo: true },
    criar: conta,
    atualizar: { ...conta, descricao: null, ativo: true },
    obrigCriar: ['nome', 'agencia', 'conta'],
    obrigAtualizar: ['nome', 'agencia', 'conta', 'ativo'],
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
    ...r.obrigCriar.map((c): [string, Record<string, unknown>] => [`${r.prefixo}_criar`, sem(r.criar, c)]),
    ...r.obrigAtualizar.map((c): [string, Record<string, unknown>] => [
      `${r.prefixo}_atualizar`,
      sem({ [r.campoId]: 7, ...r.atualizar }, c),
    ]),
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
