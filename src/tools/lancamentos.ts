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
];
