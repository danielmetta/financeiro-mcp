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
