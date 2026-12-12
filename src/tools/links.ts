import { z } from 'zod';
import { tool } from '../tool.ts';

const host = z.string().describe('host_id из webmaster_sites_list (https:example.com:443), URL или домен');
const offset = z.number().int().min(0).optional();
const limit = z.number().int().min(1).max(100).optional().describe('1–100');

export const linksTools = [
  tool({
    name: 'webmaster_external_links', title: 'Внешние ссылки', kind: 'read',
    description: 'Примеры внешних ссылок на сайт: откуда, куда, когда найдены. Всего ссылок — в поле count.',
    input: { host, offset, limit },
    run: (a, wm) => wm.host('GET', a.host, '/links/external/samples', { query: { offset: a.offset, limit: a.limit } }),
  }),
  tool({
    name: 'webmaster_external_links_history', title: 'Внешние ссылки: история', kind: 'read',
    description: 'Динамика числа внешних ссылок на сайт.',
    input: { host, indicator: z.string().optional().describe('По умолчанию LINKS_TOTAL_COUNT') },
    run: (a, wm) => wm.host('GET', a.host, '/links/external/history', { query: { indicator: a.indicator ?? 'LINKS_TOTAL_COUNT' } }),
  }),
  tool({
    name: 'webmaster_broken_links', title: 'Битые внутренние ссылки', kind: 'read',
    description: 'Примеры битых внутренних ссылок. indicators — причины: SITE_ERROR, DISALLOWED_BY_USER, UNSUPPORTED_BY_ROBOT; без них — все.',
    input: { host, indicators: z.array(z.string()).optional(), offset, limit },
    run: (a, wm) => wm.host('GET', a.host, '/links/internal/broken/samples', { query: { indicator: a.indicators, offset: a.offset, limit: a.limit } }),
  }),
  tool({
    name: 'webmaster_broken_links_history', title: 'Битые внутренние ссылки: история', kind: 'read',
    description: 'Динамика числа битых внутренних ссылок.',
    input: { host, date_from: z.string().optional(), date_to: z.string().optional() },
    run: (a, wm) => wm.host('GET', a.host, '/links/internal/broken/history', { query: { date_from: a.date_from, date_to: a.date_to } }),
  }),
];
