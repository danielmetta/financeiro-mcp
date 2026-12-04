#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';

// stdout é o canal do protocolo: avisos só no stderr
const token = (process.env.FINANCEIRO_TOKEN ?? '').trim();
if (!/^fin_[0-9a-f]{64}$/.test(token)) {
  console.error('Defina FINANCEIRO_TOKEN com um token gerado na tela Tokens de Integração do Financeiro Plus');
  process.exit(1);
}
await createServer(token).connect(new StdioServerTransport());
