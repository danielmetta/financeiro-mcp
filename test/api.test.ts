import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_KEY, BASE_URL, createApi, SOMENTE_LEITURA, TOKEN_INVALIDO } from '../src/api.js';
import { mockFetch, TOKEN } from './fetch.js';

afterEach(() => vi.restoreAllMocks());

describe('requisição', () => {
  it('usa o gateway de produção e uma x-api-key preenchida', () => {
    expect(BASE_URL).toBe('https://gateway.financeiroplus.com.br/financeiro');
    expect(API_KEY).toMatch(/^[A-Za-z0-9]{20,}$/);
  });

  it('monta a URL, manda os três headers e o corpo em JSON', async () => {
    const t = vi.spyOn(AbortSignal, 'timeout');
    const spy = mockFetch({ body: { ok: 1 } });
    expect(await createApi(TOKEN)('POST', '/lancamento/pesquisar', { body: { a: 1 } })).toEqual({ ok: 1 });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/lancamento/pesquisar`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'x-api-key': API_KEY, 'x-integration-key': TOKEN, 'Content-Type': 'application/json' });
    expect(init.body).toBe('{"a":1}');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(t).toHaveBeenCalledWith(30_000);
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

describe('tradução de erros', () => {
  it.each([
    ['401', 401, '', TOKEN_INVALIDO],
    ['403 de escopo', 403, { erro: 'Escopo insuficiente' }, SOMENTE_LEITURA],
    ['outro 403 com erro', 403, { erro: 'Rota disponível apenas para usuários autenticados' }, 'Rota disponível apenas para usuários autenticados'],
    ['403 do gateway', 403, { message: 'Forbidden' }, 'Forbidden'],
    ['400', 400, { erro: true, mensagem: 'Plano de Conta não encontrado!' }, 'Plano de Conta não encontrado!'],
    ['429 da API', 429, { erro: true, mensagem: 'Muitas requisições. Tente novamente em 5 minutos.' }, 'Muitas requisições. Tente novamente em 5 minutos.'],
    ['429 do gateway', 429, { message: 'Too Many Requests' }, 'Too Many Requests'],
    ['500 com código', 500, { erro: true, mensagem: 'Erro interno', codigo: 'abc-123' }, 'Erro 500 da API: Erro interno (código abc-123)'],
    ['500 sem código', 500, { mensagem: 'Erro interno' }, 'Erro 500 da API: Erro interno'],
    ['status desconhecido com texto bruto', 502, 'x'.repeat(400), `Erro 502 da API: ${'x'.repeat(300)}`],
    ['corpo vazio num erro', 503, undefined, 'Erro 503 da API: resposta vazia'],
    ['200 com corpo vazio', 200, undefined, 'Registro não encontrado'],
  ])('%s', async (_nome, status, body, esperado) => {
    mockFetch({ status, body });
    await expect(createApi(TOKEN)('GET', '/x')).rejects.toMatchObject({ name: 'ApiError', status, message: esperado });
  });

  it('200 com texto não-JSON devolve o texto', async () => {
    mockFetch({ body: 'OK' });
    expect(await createApi(TOKEN)('GET', '/x')).toBe('OK');
  });

  it.each([
    ['rede', new TypeError('fetch failed'), 'fetch failed'],
    ['timeout', new DOMException('The operation was aborted due to timeout', 'TimeoutError'), 'The operation was aborted due to timeout'],
  ])('%s', async (_nome, falha, motivo) => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(falha);
    await expect(createApi(TOKEN)('GET', '/x')).rejects.toMatchObject({
      name: 'ApiError',
      message: `Não foi possível falar com a API do Financeiro Plus: ${motivo}`,
    });
  });

  it('o ApiError não contém o token', async () => {
    mockFetch({ status: 401 });
    const erro = await createApi(TOKEN)('GET', '/x').catch((e: unknown) => e as Error);
    expect(JSON.stringify({ ...erro, message: erro.message, stack: erro.stack })).not.toContain(TOKEN);
  });
});
