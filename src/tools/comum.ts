import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z, type ZodRawShape } from 'zod';
import type { Api } from '../api.js';

export type Tool = {
  nome: string;
  descricao: string;
  shape: ZodRawShape;
  anotacoes: ToolAnnotations;
  // args já validados pelo SDK contra o shape; erros lançados viram isError com a mensagem
  executar: (api: Api, args: Record<string, any>) => Promise<unknown>;
};

// Explícitas em toda tool: o padrão do SDK é destructiveHint: true e openWorldHint: true
export const LEITURA: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
export const ESCRITA: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
export const EXCLUSAO: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

export const id = z.number().int().min(1);
export const data = z.iso.date(); // AAAA-MM-DD e data existente (recusa 2026-13-45)
export const pagina = {
  paginaAtual: z.number().int().min(1).optional(),
  itensPorPagina: z.number().int().min(1).max(200).optional(),
};

// A API troca as duas datas pelo mês corrente quando falta uma, sem avisar
export function datasJuntas(a: Record<string, any>) {
  if (!a.vencimentoDe !== !a.vencimentoAte) {
    throw new Error('Informe vencimentoDe e vencimentoAte juntos, ou nenhum dos dois (sem datas: mês corrente).');
  }
}

export function registrar(server: McpServer, api: Api, tools: Tool[]) {
  for (const t of tools) {
    server.registerTool(t.nome, { description: t.descricao, inputSchema: t.shape, annotations: t.anotacoes }, async (args) => ({
      content: [{ type: 'text' as const, text: JSON.stringify(await t.executar(api, args)) }],
    }));
  }
}
