import { expect } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { chamada, mockFetch, TOKEN } from './fetch.js';

export async function conectar() {
  const [transporteCliente, transporteServidor] = InMemoryTransport.createLinkedPair();
  await createServer(TOKEN).connect(transporteServidor);
  const client = new Client({ name: 'teste', version: '0.0.0' });
  await client.connect(transporteCliente);
  return client;
}

export const texto = (r: Awaited<ReturnType<Client['callTool']>>) => (r.content as Array<{ text: string }>)[0].text;

export const sem = (obj: Record<string, unknown>, campo: string) => {
  const { [campo]: _, ...resto } = obj;
  return resto;
};

export type Caso = {
  tool: string;
  args: Record<string, unknown>;
  method: string;
  path: string;
  query?: Record<string, string>;
  body?: unknown;
};

// Entrada válida: chama a rota esperada e devolve o JSON da API compacto como texto
export async function conferirCaso(client: Client, c: Caso) {
  const spy = mockFetch({ body: { ok: true } });
  const r = await client.callTool({ name: c.tool, arguments: c.args });
  expect(r.isError).toBeFalsy();
  expect(texto(r)).toBe('{"ok":true}');
  expect(spy).toHaveBeenCalledTimes(1);
  expect(chamada(spy)).toEqual({ method: c.method, path: c.path, query: c.query ?? {}, body: c.body });
}

// Entrada inválida: isError sem chamar a API; devolve o texto do erro
export async function conferirRecusa(client: Client, tool: string, args: Record<string, unknown>) {
  const spy = mockFetch();
  const r = await client.callTool({ name: tool, arguments: args });
  expect(r.isError).toBe(true);
  expect(spy).not.toHaveBeenCalled();
  return texto(r);
}
