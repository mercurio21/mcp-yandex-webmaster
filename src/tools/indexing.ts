import { z } from 'zod';
import { tool } from '../tool.ts';

const host = z.string().describe('host_id из webmaster_sites_list (https:example.com:443), URL или домен');
const dateFrom = z.string().optional().describe('Начало периода, ISO 8601');
const dateTo = z.string().optional().describe('Конец периода, ISO 8601');
const offset = z.number().int().min(0).optional();
const limit = z.number().int().min(1).max(100).optional().describe('1–100');

export const indexingTools = [
  tool({
    name: 'webmaster_indexing_history', title: 'История индексирования', kind: 'read',
    description: 'Сколько страниц загрузил робот и с какими HTTP-кодами (2XX, 3XX, 4XX, 5XX, прочее) по датам. Без дат — за сегодня.',
    input: { host, date_from: dateFrom, date_to: dateTo },
    run: (a, wm) => wm.host('GET', a.host, '/indexing/history', { query: { date_from: a.date_from, date_to: a.date_to } }),
  }),
  tool({
    name: 'webmaster_indexing_samples', title: 'Примеры загруженных страниц', kind: 'read',
    description: 'Список страниц, загруженных роботом (до 50 000 URL), с HTTP-кодом и датой.',
    input: { host, offset, limit },
    run: (a, wm) => wm.host('GET', a.host, '/indexing/samples', { query: { offset: a.offset, limit: a.limit } }),
  }),
  tool({
    name: 'webmaster_in_search_history', title: 'Страницы в поиске: история', kind: 'read',
    description: 'Динамика числа страниц сайта в поиске. Без дат — за сегодня.',
    input: { host, date_from: dateFrom, date_to: dateTo },
    run: (a, wm) => wm.host('GET', a.host, '/search-urls/in-search/history', { query: { date_from: a.date_from, date_to: a.date_to } }),
  }),
  tool({
    name: 'webmaster_in_search_samples', title: 'Страницы в поиске: примеры', kind: 'read',
    description: 'Примеры страниц, которые сейчас есть в поиске.',
    input: { host, offset, limit },
    run: (a, wm) => wm.host('GET', a.host, '/search-urls/in-search/samples', { query: { offset: a.offset, limit: a.limit } }),
  }),
  tool({
    name: 'webmaster_search_events_history', title: 'Появление и исчезновение из поиска: история', kind: 'read',
    description: 'Сколько страниц появилось в поиске и сколько исчезло, по датам.',
    input: { host, date_from: dateFrom, date_to: dateTo },
    run: (a, wm) => wm.host('GET', a.host, '/search-urls/events/history', { query: { date_from: a.date_from, date_to: a.date_to } }),
  }),
  tool({
    name: 'webmaster_search_events_samples', title: 'Появление и исчезновение из поиска: примеры', kind: 'read',
    description: 'Примеры страниц, которые появились в поиске или пропали из него, с причиной.',
    input: { host, offset, limit },
    run: (a, wm) => wm.host('GET', a.host, '/search-urls/events/samples', { query: { offset: a.offset, limit: a.limit } }),
  }),
  tool({
    name: 'webmaster_important_urls', title: 'Важные страницы', kind: 'read',
    description: 'Страницы под мониторингом («Важные страницы»): статус индексации и поиска, последние изменения.',
    input: { host },
    run: (a, wm) => wm.host('GET', a.host, '/important-urls'),
  }),
  tool({
    name: 'webmaster_important_url_history', title: 'Важная страница: история', kind: 'read',
    description: 'История изменений одной страницы из мониторинга важных страниц.',
    input: { host, url: z.string().describe('Полный URL страницы') },
    run: (a, wm) => wm.host('GET', a.host, '/important-urls/history', { query: { url: a.url } }),
  }),
  tool({
    name: 'webmaster_sitemaps_list', title: 'Карты сайта', kind: 'read',
    description: 'Карты сайта, известные роботу (в том числе найденные в robots.txt). Постранично: from — id последней виденной, parent_id — для вложенных в индексную.',
    input: { host, parent_id: z.string().optional(), from: z.string().optional(), limit },
    run: (a, wm) => wm.host('GET', a.host, '/sitemaps', { query: { parent_id: a.parent_id, from: a.from, limit: a.limit } }),
  }),
  tool({
    name: 'webmaster_sitemap_get', title: 'Карта сайта', kind: 'read',
    description: 'Сведения об одной карте сайта: статус, число URL, ошибки.',
    input: { host, sitemap_id: z.string() },
    run: (a, wm) => wm.host('GET', a.host, `/sitemaps/${encodeURIComponent(a.sitemap_id)}`),
  }),
  tool({
    name: 'webmaster_user_sitemaps_list', title: 'Карты сайта, добавленные пользователем', kind: 'read',
    description: 'Карты сайта, добавленные в Вебмастер вручную.',
    input: { host, offset: z.string().optional().describe('id карты, после которой продолжить'), limit },
    run: (a, wm) => wm.host('GET', a.host, '/user-added-sitemaps', { query: { offset: a.offset, limit: a.limit } }),
  }),
  tool({
    name: 'webmaster_sitemap_add', title: 'Добавить карту сайта', kind: 'write',
    description: 'ИЗМЕНЯЕТ данные: добавляет карту сайта по URL. Возвращает sitemap_id.',
    input: { host, url: z.string().describe('Полный URL sitemap.xml') },
    run: (a, wm) => wm.host('POST', a.host, '/user-added-sitemaps', { json: { url: a.url } }),
  }),
  tool({
    name: 'webmaster_sitemap_delete', title: 'Удалить карту сайта', kind: 'destructive',
    description: 'НЕОБРАТИМО: удаляет добавленную пользователем карту сайта. Только по просьбе пользователя.',
    input: { host, sitemap_id: z.string().describe('id из webmaster_user_sitemaps_list') },
    run: (a, wm) => wm.host('DELETE', a.host, `/user-added-sitemaps/${encodeURIComponent(a.sitemap_id)}`),
  }),
  tool({
    name: 'webmaster_recrawl_quota', title: 'Квота переобхода', kind: 'read',
    description: 'Дневная квота на переобход страниц и её остаток.',
    input: { host },
    run: (a, wm) => wm.host('GET', a.host, '/recrawl/quota'),
  }),
  tool({
    name: 'webmaster_recrawl_queue', title: 'Очередь переобхода', kind: 'read',
    description: 'Задачи на переобход страниц с состоянием.',
    input: { host, offset, limit: z.number().int().min(1).max(100).optional(), date_from: dateFrom, date_to: dateTo },
    run: (a, wm) => wm.host('GET', a.host, '/recrawl/queue', { query: { offset: a.offset, limit: a.limit, date_from: a.date_from, date_to: a.date_to } }),
  }),
  tool({
    name: 'webmaster_recrawl_task', title: 'Задача переобхода', kind: 'read',
    description: 'Состояние одной задачи на переобход (task_id из webmaster_recrawl_url).',
    input: { host, task_id: z.string() },
    run: (a, wm) => wm.host('GET', a.host, `/recrawl/queue/${encodeURIComponent(a.task_id)}`),
  }),
  tool({
    name: 'webmaster_recrawl_url', title: 'Отправить страницу на переобход', kind: 'write',
    description: 'ИЗМЕНЯЕТ данные и расходует дневную квоту: отправляет страницу на переобход. Возвращает task_id и остаток квоты. Сначала проверь webmaster_recrawl_quota.',
    input: { host, url: z.string().describe('Полный URL страницы сайта') },
    run: (a, wm) => wm.host('POST', a.host, '/recrawl/queue', { json: { url: a.url } }),
  }),
];
