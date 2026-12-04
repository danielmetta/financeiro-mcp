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
