export const BASE_URL = 'https://gateway.financeiroplus.com.br/financeiro';
// x-api-key pública: a mesma que já está no bundle do Web de produção; não é segredo
export const API_KEY = 'pWgASg7yE54MqBJEvmiQM52sGWBPQAlO17eweVGu';

export const TOKEN_INVALIDO = 'Token inválido, revogado ou expirado. Gere outro na tela Tokens de Integração do Financeiro Plus.';
export const SOMENTE_LEITURA = 'Este token é somente leitura. Gere um token de Leitura e escrita para alterar dados.';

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
    let res: Response;
    let texto: string;
    try {
      res = await fetch(url, {
        method,
        headers: { 'x-api-key': API_KEY, 'x-integration-key': token, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      texto = await res.text();
    } catch (e) {
      throw new ApiError(0, `Não foi possível falar com a API do Financeiro Plus: ${e instanceof Error ? e.message : String(e)}`);
    }
    let json: any;
    try {
      json = texto ? JSON.parse(texto) : undefined;
    } catch {
      json = undefined;
    }
    if (res.ok) {
      // Os select da API fazem response.json(undefined) quando o ID não existe
      if (!texto) throw new ApiError(res.status, 'Registro não encontrado');
      return json ?? texto;
    }
    throw new ApiError(res.status, traduzir(res.status, json, texto));
  };
}

function traduzir(status: number, json: any, texto: string): string {
  if (status === 401) return TOKEN_INVALIDO;
  if (status === 403 && json?.erro === 'Escopo insuficiente') return SOMENTE_LEITURA;
  // Ordem: mensagem → erro (só se string; o 400 manda erro: true) → message (API Gateway) → texto bruto
  const mensagem =
    [json?.mensagem, json?.erro, json?.message].find((m) => typeof m === 'string') ?? (texto.slice(0, 300) || 'resposta vazia');
  if (status === 400 || status === 403 || status === 429) return mensagem;
  if (status === 500) return `Erro 500 da API: ${mensagem}${json?.codigo ? ` (código ${json.codigo})` : ''}`;
  return `Erro ${status} da API: ${mensagem}`;
}
