# mcp-yandex-webmaster

MCP-сервер Яндекс Вебмастера (API v4) для агентов: сайты и подтверждение прав, ИКС, диагностика, поисковые запросы, индексация, страницы в поиске, карты сайта, переобход, ссылки. 35 инструментов; изменяющие помечены `readOnlyHint: false`, удаление — `destructiveHint: true`.

## Как это работает
- Stateless MCP по HTTP (JSON, без SSE) в Yandex Cloud Function за API Gateway. Шлюз нужен, чтобы заголовки дошли до функции.
- Ключей на сервере нет. Токен Яндекс ID получает и обновляет роутер (OAuth 2.0, общее приложение), на сервер он приходит в `Authorization: Bearer` (также принимается `X-Yandex-Oauth-Token`).
- Токен Яндекс ID, не Yandex Cloud: API Вебмастера не принимает IAM-токены и API-ключи.

## Токен
1. Создать приложение на https://oauth.yandex.ru/ с правами «Яндекс.Вебмастер» (`webmaster:hostinfo`, `webmaster:verify`).
2. Получить токен: `https://oauth.yandex.ru/authorize?response_type=token&client_id=<ClientID>`.
3. Сохранить в роутере в поле `X-Yandex-Oauth-Token`.

## Разработка
```
npm ci && npm run check && npm test && npm run build
npm run dev   # http://127.0.0.1:8787/mcp
```

## Деплой
Пуш в `main` → GitHub Actions: проверки, тесты, сборка, деплой функции и шлюза в Yandex Cloud, смоук-тест `tools/list`. Нужны секрет `YC_SA_JSON_CREDENTIALS` и переменные `YC_FOLDER_ID`, `YC_FUNCTION_NAME`, `YC_GATEWAY_NAME`.
