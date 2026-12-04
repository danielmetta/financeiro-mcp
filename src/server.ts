import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createApi } from './api.js';
import { cadastros } from './tools/cadastros.js';
import { cartao } from './tools/cartao.js';
import { registrar } from './tools/comum.js';
import { lancamentos } from './tools/lancamentos.js';
import { listagem } from './tools/listagem.js';

export function createServer(token: string): McpServer {
  const server = new McpServer({ name: 'financeiroplus-mcp', version: '0.1.0' });
  registrar(server, createApi(token), [...lancamentos, ...cartao, ...cadastros, ...listagem]);
  return server;
}
