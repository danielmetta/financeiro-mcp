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
