import { vi } from 'vitest';

export const TOKEN = 'fin_' + '0'.repeat(64);

type Resposta = { status?: number; body?: unknown };

// Cada chamada ao fetch consome a próxima resposta (a última se repete). Sem argumentos: 200 com {"ok":true}.
// body string vai como texto bruto; undefined vira corpo vazio; o resto vira JSON.
export function mockFetch(...respostas: Resposta[]) {
  const fila = respostas.length ? respostas : [{ body: { ok: true } }];
  let i = 0;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    const r = fila[Math.min(i++, fila.length - 1)];
    const corpo = r.body === undefined ? '' : typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return new Response(corpo, { status: r.status ?? 200 });
  });
}

// Lê a n-ésima chamada ao fetch como { method, path (sem /financeiro), query, body }
export function chamada(spy: ReturnType<typeof mockFetch>, n = 0) {
  const [url, init] = spy.mock.calls[n] as [string, RequestInit];
  const u = new URL(url);
  return {
    method: init.method,
    path: u.pathname.replace(/^\/financeiro/, ''),
    query: Object.fromEntries(u.searchParams),
    body: init.body ? JSON.parse(init.body as string) : undefined,
  };
}
