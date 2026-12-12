import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { WebmasterClient } from './webmaster.ts';
import { register } from './tool.ts';
import { sitesTools } from './tools/sites.ts';
import { searchTools } from './tools/search.ts';
import { indexingTools } from './tools/indexing.ts';
import { linksTools } from './tools/links.ts';

export const ALL_TOOLS = [...sitesTools, ...searchTools, ...indexingTools, ...linksTools];

const INSTRUCTIONS = 'Яндекс Вебмастер: сайты и подтверждение прав, ИКС, диагностика, поисковые запросы, индексация и страницы в поиске, карты сайта, переобход, ссылки. ' +
  'Начни с webmaster_sites_list: оттуда берётся host_id (https:example.com:443; URL или домен тоже подойдут). Статистика есть только у сайтов с подтверждёнными правами. ' +
  'Добавление сайта, карт сайта и переобход — только по просьбе пользователя; удаление сайта и карт сайта необратимо. ' +
  'При ошибке читай её текст: там написано, можно ли повторить.';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/** One stateless MCP exchange; the router sends the user's OAuth token as Authorization: Bearer (or X-Yandex-Oauth-Token). */
export async function handleMcp(req: Request, fetchImpl: typeof fetch = fetch): Promise<Response> {
  if (req.method !== 'POST') {
    return json(405, { jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed: stateless server, POST only' }, id: null });
  }
  const token = (req.headers.get('x-yandex-oauth-token') ?? req.headers.get('authorization'))?.trim();
  if (!token) {
    return json(401, {
      jsonrpc: '2.0', id: null,
      error: { code: -32001, message: 'Нет токена Яндекса: нужен заголовок X-Yandex-Oauth-Token (OAuth-токен Яндекс ID с правами Вебмастера, BYOK в роутере).' },
    });
  }
  const server = new McpServer({ name: 'yandex-webmaster', version: '0.1.0' }, { instructions: INSTRUCTIONS });
  register(server, new WebmasterClient(token, fetchImpl), ALL_TOOLS);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    await server.close();
  }
}
