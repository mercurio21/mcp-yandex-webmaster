// Yandex Webmaster API v4 client. Auth: Yandex ID OAuth token of a real user (not a Cloud IAM token / API key).
// Error texts are written for the agent: it never sees HTTP headers, so every hint goes into the text.
import { createHash } from 'node:crypto';

export const WM_BASE = 'https://api.webmaster.yandex.net/v4';
const TIMEOUT_MS = 20_000;
const BODY_SNIPPET = 1500;

export class WmError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type RequestOptions = {
  query?: Record<string, string | number | boolean | Array<string | number> | undefined>;
  json?: unknown;
};

/** The router may store the value with or without a scheme; Webmaster wants `OAuth <token>`. */
export function authHeader(raw: string): string {
  const t = raw.trim().replace(/^(oauth|bearer)\s+/i, '');
  return `OAuth ${t}`;
}

/** Accepts a host id (`https:example.com:443`), a URL (`https://example.com/`) or a bare domain. */
export function normalizeHostId(input: string): string {
  const s = input.trim();
  if (/^(https?):[^/:]+:\d+$/i.test(s)) return s.toLowerCase();
  const m = /^(https?):\/\/([^/:?#]+)(?::(\d+))?/i.exec(s);
  if (m) {
    const scheme = m[1].toLowerCase();
    return `${scheme}:${m[2].toLowerCase()}:${m[3] ?? (scheme === 'https' ? '443' : '80')}`;
  }
  if (/^[^/:\s]+\.[^/:\s]+$/.test(s)) return `https:${s.toLowerCase()}:443`;
  throw new WmError(`Не понял идентификатор сайта «${input}». Нужен host_id вида https:example.com:443 (его даёт webmaster_sites_list), URL или домен.`, 400);
}

const userIds = new Map<string, number>();

export class WebmasterClient {
  #auth: string;
  #key: string;
  #fetch: typeof fetch;
  #base: string;

  constructor(token: string, fetchImpl: typeof fetch = fetch, base = WM_BASE) {
    this.#auth = authHeader(token);
    this.#fetch = fetchImpl;
    this.#base = base;
    this.#key = createHash('sha256').update(token).digest('hex');
  }

  async userId(): Promise<number> {
    const cached = userIds.get(this.#key);
    if (cached) return cached;
    const r = await this.request('GET', '/user') as { user_id?: number | string };
    const id = Number(r?.user_id);
    if (!id) throw new WmError('Вебмастер не вернул user_id в GET /v4/user.', 502);
    userIds.set(this.#key, id);
    return id;
  }

  /** Path relative to /user/{id}/hosts/{host}/ ; host accepts any form understood by normalizeHostId. */
  async host(method: string, host: string, sub: string, opts: RequestOptions = {}): Promise<unknown> {
    const uid = await this.userId();
    const h = encodeURIComponent(normalizeHostId(host));
    return this.request(method, `/user/${uid}/hosts/${h}${sub}`, opts);
  }

  async request(method: string, path: string, opts: RequestOptions = {}): Promise<unknown> {
    const label = `${method} ${path.replace(/\/user\/\d+/, '/user/{id}')}`;
    const url = new URL(this.#base + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v === undefined) continue;
      if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, String(x)));
      else url.searchParams.set(k, String(v));
    }
    const headers: Record<string, string> = { authorization: this.#auth, accept: 'application/json' };
    let body: string | undefined;
    if (opts.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.json); }
    let res: Response;
    try {
      res = await this.#fetch(url.toString(), { method, headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      const timeout = err instanceof Error && err.name === 'TimeoutError';
      throw new WmError(
        `${label}: ${timeout ? `Вебмастер не ответил за ${TIMEOUT_MS / 1000} с` : `сетевая ошибка (${String(err)})`}. ` +
        (method === 'GET' ? 'Можно повторить через 10–30 секунд.' : 'Запрос на изменение мог дойти: перед повтором проверь текущее состояние.'),
        504,
      );
    }
    const text = await res.text();
    if (!res.ok) throw new WmError(describeFailure(res.status, text, label, method !== 'GET'), res.status);
    if (!text) return { ok: true };
    try { return JSON.parse(text); } catch { return { raw: text.slice(0, BODY_SNIPPET) }; }
  }
}

export function describeFailure(s: number, body: string, label: string, write: boolean): string {
  let code = '';
  try { code = (JSON.parse(body) as { error_code?: string }).error_code ?? ''; } catch { /* not JSON */ }
  const snippet = body.replace(/\s+/g, ' ').trim().slice(0, BODY_SNIPPET);
  const wm = snippet ? ` Ответ Вебмастера: ${snippet}` : '';
  if (s === 401 || code === 'INVALID_OAUTH_TOKEN') return `${label}: токен не принят (HTTP ${s}${code ? `, ${code}` : ''}). Повтор не поможет: токен неверный, просрочен или отозван. Пусть пользователь выпустит новый OAuth-токен Яндекс ID с правами Вебмастера и заново сохранит его в роутере.${wm}`;
  if (s === 403) {
    if (code === 'HOSTS_LIMIT_EXCEEDED') return `${label}: достигнут лимит сайтов в аккаунте Вебмастера (HOSTS_LIMIT_EXCEEDED).${wm}`;
    return `${label}: нет прав (HTTP 403${code ? `, ${code}` : ''}). У токена нет доступа к Вебмастеру (нужны права webmaster:hostinfo, webmaster:verify) или аккаунт не владелец сайта. Повтор не поможет.${wm}`;
  }
  if (s === 404) {
    if (code === 'HOST_NOT_VERIFIED') return `${label}: права на сайт не подтверждены (HOST_NOT_VERIFIED). Статистика доступна только после подтверждения: webmaster_verification_get → разместить код → webmaster_verification_start.${wm}`;
    if (code === 'HOST_NOT_LOADED' || code === 'HOST_NOT_INDEXED') return `${label}: данных пока нет (${code}): Яндекс ещё не загрузил/не проиндексировал сайт. Повтори позже, не сейчас.${wm}`;
    return `${label}: не найдено (HTTP 404${code ? `, ${code}` : ''}). Проверь host_id по webmaster_sites_list.${wm}`;
  }
  if (s === 409) return `${label}: конфликт (HTTP 409${code ? `, ${code}` : ''}): действие уже выполнено или идёт. Повтор не нужен — прочитай текущее состояние.${wm}`;
  if (s === 429) {
    if (code === 'QUOTA_EXCEEDED') return `${label}: дневная квота исчерпана (QUOTA_EXCEEDED). Повтор сегодня не поможет; остаток смотри в webmaster_recrawl_quota.${wm}`;
    return `${label}: Вебмастер ограничил частоту запросов (HTTP 429), запрос НЕ выполнен. Повтори через 30–60 с, не в цикле.${wm}`;
  }
  if (s >= 400 && s < 500) return `${label}: Вебмастер отклонил запрос (HTTP ${s}${code ? `, ${code}` : ''}). Исправь параметры по тексту ошибки; повтор без изменений не поможет.${wm}`;
  return `${label}: ошибка на стороне Вебмастера (HTTP ${s}).` + (write ? ' Изменение могло примениться: перед повтором проверь текущее состояние.' : ' Повтори через 30–60 секунд.') + wm;
}
