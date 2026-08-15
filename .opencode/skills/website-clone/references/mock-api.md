# Mock API Contract

Create a sanitized contract for every first-party data request that affects the UI.

```json
{
  "id": "catalog-list",
  "method": "GET",
  "path": "/api/catalog",
  "query": {
    "page": "number",
    "sort": "newest | popular"
  },
  "requestBody": null,
  "responses": {
    "success": { "status": 200, "fixture": "catalog.success.json" },
    "empty": { "status": 200, "fixture": "catalog.empty.json" },
    "error": { "status": 500, "fixture": "problem.json" }
  },
  "latencyMs": 250,
  "consumers": ["CatalogGrid", "Pagination"]
}
```

## Rules

- Match observable method, path, query handling, status, headers, and JSON envelope.
- Replace production IDs, names, emails, addresses, tokens, and free-text user content with synthetic values.
- Model loading, success, empty, validation, unauthorized-looking UI without real authentication, server error, retry, and pagination where observed.
- Keep fixtures deterministic. Use a seeded generator only when variation is part of the UI.
- Mutations update a local in-memory store and return the same response shape the UI expects.
- Keep mock handlers and fixtures outside presentational components.
- Do not forward cookies, auth headers, analytics events, or private requests to the original site.
- Preserve latency only when it affects visible loading behavior; keep tests able to bypass or control delays.

## Preferred Implementations

- Existing framework route handlers when the project already has a server runtime.
- MSW for a frontend-only application or when browser and test interception should share contracts.
- A minimal local server only when downloads, streaming, SSE, or server-specific behavior requires it.

## Verification

- Every UI request is served locally.
- Unknown mock routes fail loudly during development.
- Fixtures validate against TypeScript types or a runtime schema when the project uses one.
- Error and empty states have dedicated interaction tests.
- Production builds do not accidentally enable mock service workers unless the clone is intentionally a standalone mocked demo.
