import { z } from 'zod';
import { tool } from '../tool.ts';

const host = z.string().describe('host_id из webmaster_sites_list (https:example.com:443), URL или домен');
const dateFrom = z.string().optional().describe('Начало периода, ISO 8601 (по умолчанию последняя неделя)');
const dateTo = z.string().optional().describe('Конец периода, ISO 8601');
const indicator = z.enum(['TOTAL_SHOWS', 'TOTAL_CLICKS', 'AVG_SHOW_POSITION', 'AVG_CLICK_POSITION']);
const device = z.enum(['ALL', 'DESKTOP', 'MOBILE_AND_TABLET', 'MOBILE', 'TABLET']).optional().describe('Устройство, по умолчанию ALL');

export const searchTools = [
  tool({
    name: 'webmaster_popular_queries', title: 'Популярные запросы', kind: 'read',
    description: 'Популярные поисковые запросы сайта за период: query_id, текст, показатели (показы, клики, позиции). До 500 за страницу (offset/limit).',
    input: {
      host, order_by: z.enum(['TOTAL_SHOWS', 'TOTAL_CLICKS']).describe('Сортировка'),
      indicators: z.array(indicator).optional().describe('Какие показатели вернуть (по умолчанию все)'),
      device, date_from: dateFrom, date_to: dateTo,
      offset: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(500).optional(),
    },
    run: (a, wm) => wm.host('GET', a.host, '/search-queries/popular', {
      query: { order_by: a.order_by, query_indicator: a.indicators, device_type_indicator: a.device, date_from: a.date_from, date_to: a.date_to, offset: a.offset, limit: a.limit },
    }),
  }),
  tool({
    name: 'webmaster_queries_history', title: 'История по всем запросам', kind: 'read',
    description: 'Динамика показов, кликов и позиций по всем запросам сайта вместе: показатель → точки {date, value}.',
    input: { host, indicators: z.array(indicator).optional(), device, date_from: dateFrom, date_to: dateTo },
    run: (a, wm) => wm.host('GET', a.host, '/search-queries/all/history', {
      query: { query_indicator: a.indicators, device_type_indicator: a.device, date_from: a.date_from, date_to: a.date_to },
    }),
  }),
  tool({
    name: 'webmaster_query_history', title: 'История одного запроса', kind: 'read',
    description: 'Динамика показов, кликов и позиций по одному запросу (query_id из webmaster_popular_queries).',
    input: { host, query_id: z.string(), indicators: z.array(indicator).optional(), device, date_from: dateFrom, date_to: dateTo },
    run: (a, wm) => wm.host('GET', a.host, `/search-queries/${encodeURIComponent(a.query_id)}/history`, {
      query: { query_indicator: a.indicators, device_type_indicator: a.device, date_from: a.date_from, date_to: a.date_to },
    }),
  }),
];
