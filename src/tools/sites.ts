import { z } from 'zod';
import { tool } from '../tool.ts';

const host = z.string().describe('host_id из webmaster_sites_list (https:example.com:443), либо URL или домен сайта');

export const sitesTools = [
  tool({
    name: 'webmaster_user', title: 'Пользователь', kind: 'read',
    description: 'user_id владельца токена (GET /v4/user). Нужен только для диагностики: остальные инструменты подставляют его сами.',
    input: {},
    run: (_a, wm) => wm.request('GET', '/user'),
  }),
  tool({
    name: 'webmaster_sites_list', title: 'Список сайтов', kind: 'read',
    description: 'Сайты пользователя в Вебмастере: host_id, ссылки, статус подтверждения прав, главное зеркало. Начни отсюда.',
    input: {},
    run: async (_a, wm) => wm.request('GET', `/user/${await wm.userId()}/hosts`),
  }),
  tool({
    name: 'webmaster_site_get', title: 'Сайт', kind: 'read',
    description: 'Сведения о сайте: статус добавления и индексации, главное зеркало, проблемы.',
    input: { host },
    run: (a, wm) => wm.host('GET', a.host, ''),
  }),
  tool({
    name: 'webmaster_site_summary', title: 'Сводка по сайту', kind: 'read',
    description: 'ИКС (SQI), число страниц в поиске и исключённых, число проблем по уровням важности.',
    input: { host },
    run: (a, wm) => wm.host('GET', a.host, '/summary'),
  }),
  tool({
    name: 'webmaster_sqi_history', title: 'История ИКС', kind: 'read',
    description: 'Изменения индекса качества сайта (ИКС) за год.',
    input: { host, date_from: z.string().optional().describe('ISO 8601, например 2026-01-01'), date_to: z.string().optional() },
    run: (a, wm) => wm.host('GET', a.host, '/sqi-history', { query: { date_from: a.date_from, date_to: a.date_to } }),
  }),
  tool({
    name: 'webmaster_diagnostics', title: 'Диагностика сайта', kind: 'read',
    description: 'Найденные проблемы сайта: тип → {severity (FATAL/CRITICAL/POSSIBLE_PROBLEM/RECOMMENDATION), state, last_state_update}.',
    input: { host },
    run: (a, wm) => wm.host('GET', a.host, '/diagnostics'),
  }),
  tool({
    name: 'webmaster_owners', title: 'Владельцы сайта', kind: 'read',
    description: 'Пользователи, подтвердившие права на сайт.',
    input: { host },
    run: (a, wm) => wm.host('GET', a.host, '/owners'),
  }),
  tool({
    name: 'webmaster_verification_get', title: 'Подтверждение прав: статус', kind: 'read',
    description: 'Состояние подтверждения прав, код (verification_uin) для размещения на сайте и доступные способы.',
    input: { host },
    run: (a, wm) => wm.host('GET', a.host, '/verification'),
  }),
  tool({
    name: 'webmaster_site_add', title: 'Добавить сайт', kind: 'write',
    description: 'ИЗМЕНЯЕТ данные: добавляет сайт в список Вебмастера. После этого нужно подтвердить права (webmaster_verification_get → разместить код → webmaster_verification_start). Возвращает host_id.',
    input: { url: z.string().describe('Адрес сайта с протоколом, например https://example.com') },
    run: async (a, wm) => wm.request('POST', `/user/${await wm.userId()}/hosts`, { json: { host_url: a.url } }),
  }),
  tool({
    name: 'webmaster_verification_start', title: 'Подтверждение прав: запуск', kind: 'write',
    description: 'ИЗМЕНЯЕТ данные: запускает проверку прав. Сначала разместите код из webmaster_verification_get выбранным способом: DNS (TXT-запись), HTML_FILE, META_TAG или WHOIS.',
    input: { host, type: z.enum(['DNS', 'HTML_FILE', 'META_TAG', 'WHOIS']).describe('Способ подтверждения') },
    run: (a, wm) => wm.host('POST', a.host, '/verification', { query: { verification_type: a.type } }),
  }),
  tool({
    name: 'webmaster_site_delete', title: 'Удалить сайт', kind: 'destructive',
    description: 'НЕОБРАТИМО: удаляет сайт из Вебмастера вместе со статистикой. Только по прямой просьбе пользователя.',
    input: { host },
    run: (a, wm) => wm.host('DELETE', a.host, ''),
  }),
];
