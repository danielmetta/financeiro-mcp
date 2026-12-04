import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_KEY, BASE_URL, createApi } from '../src/api.js';
import { mockFetch, TOKEN } from './fetch.js';

afterEach(() => vi.restoreAllMocks());

describe('requisição', () => {
  it('usa o gateway de produção e uma x-api-key preenchida', () => {
    expect(BASE_URL).toBe('https://gateway.financeiroplus.com.br/financeiro');
    expect(API_KEY).toMatch(/^[A-Za-z0-9]{20,}$/);
  });

  it('monta a URL, manda os três headers e o corpo em JSON', async () => {
    const spy = mockFetch({ body: { ok: 1 } });
    expect(await createApi(TOKEN)('POST', '/lancamento/pesquisar', { body: { a: 1 } })).toEqual({ ok: 1 });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/lancamento/pesquisar`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'x-api-key': API_KEY, 'x-integration-key': TOKEN, 'Content-Type': 'application/json' });
    expect(init.body).toBe('{"a":1}');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('põe a query na URL e não manda corpo sem body', async () => {
    const spy = mockFetch();
    await createApi(TOKEN)('GET', '/listagem', { query: { action: 'parcela', ativo: '1' } });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/listagem?action=parcela&ativo=1`);
    expect(init.body).toBeUndefined();
  });

  it('usa o token de cada instância, sem estado global', async () => {
    const spy = mockFetch();
    const outro = 'fin_' + 'f'.repeat(64);
    await createApi(TOKEN)('GET', '/a');
    await createApi(outro)('GET', '/b');
    const headers = spy.mock.calls.map(([, init]) => (init as RequestInit).headers as Record<string, string>);
    expect(headers.map((h) => h['x-integration-key'])).toEqual([TOKEN, outro]);
  });
});
