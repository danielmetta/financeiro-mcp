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
