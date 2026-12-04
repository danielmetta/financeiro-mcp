export const BASE_URL = 'https://gateway.financeiroplus.com.br/financeiro';
// x-api-key pública: a mesma que já está no bundle do Web de produção; não é segredo
export const API_KEY = 'pWgASg7yE54MqBJEvmiQM52sGWBPQAlO17eweVGu';

export class ApiError extends Error {
  // Guarda só status e mensagem: nunca headers, para o token não vazar em log ou erro
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Opcoes = { body?: unknown; query?: Record<string, string> };
export type Api = (method: string, path: string, opcoes?: Opcoes) => Promise<unknown>;

export function createApi(token: string): Api {
  return async (method, path, { body, query } = {}) => {
    const url = BASE_URL + path + (query ? `?${new URLSearchParams(query)}` : '');
    const res = await fetch(url, {
      method,
      headers: { 'x-api-key': API_KEY, 'x-integration-key': token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const texto = await res.text();
    return texto ? JSON.parse(texto) : undefined;
  };
}
