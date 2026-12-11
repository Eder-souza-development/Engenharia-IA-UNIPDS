# Incident Report: DB Leaky Connections

**Endpoint:** `GET /students/db-leaky-connections`
**Service:** `alumnus_app_f9e0`
**Investigated:** 2026-12-02, last 15 minutes
**Stack:** local (Prometheus `:9090`, Loki `:3100`, Tempo `:3200`)

## Summary

The endpoint returns HTTP 500 on almost every request. Each request acquires a connection with `pool.connect()` and never releases it. The pool has a maximum of 2 connections, so once they are taken, every later request waits 1 second for a free connection, times out, and fails.

## Correlation table

| Source | Evidence | Meaning |
|---|---|---|
| **Prometheus** | ~4 responses `200` vs ~449 responses `500` in 15 min. Median latency: 50 ms (200), 1750 ms (500). | Systematic failure. The 500s wait for the pool timeout before failing. |
| **Loki** | `Error processing request` with `err_message="timeout exceeded when trying to connect"` (`detected_level=error`), repeating every ~2 s. | The error comes from `pg-pool`: the pool is exhausted. |
| **Stack trace** | `pg-pool/index.js:45` → `DbLeakyConnectionsScenario.createConnection` (`main.ts:52`, `pool.connect()`) → handler (`main.ts:84`). | The failure happens when requesting a connection, before any query runs. |
| **Tempo** | Failed traces have 4 spans (`GET` → `GET /students/db-leaky-connections` → `request` → `handler`), last 1004–1012 ms, all with status ERROR. The `handler` span carries an `exception` event (`timeout exceeded when trying to connect`). | Time is spent waiting on the pool. No query or release spans exist. |
| **Code** | `createConnection` pushes each client into `leakedConnections`; the handler replies without calling `client.release()` ("BUG: Missing cleanup!"). | Root cause confirmed. |

## Reproduction

```bash
curl -X POST http://localhost:9000/students/db-leaky-connections/reset
for i in 1 2 3 4 5; do
  curl -s -o /dev/null -w "req$i: %{http_code} %{time_total}s\n" \
    http://localhost:9000/students/db-leaky-connections
done
```

Observed: `200` (~5 ms), then `500` (~1.0 s) for the remaining requests.

## Root cause

`src/scenarios/db-leaky-connections/main.ts`:

- Line 52: `const client = await this.pool.connect()` acquires a connection.
- Line 84: the handler calls `createConnection`, runs the query, and replies without releasing the client.

## Fix

```typescript
const client = await this.pool.connect()
try {
  const result = await client.query('SELECT * FROM students LIMIT 1')
  return reply.send({ students: result.rows })
} finally {
  client.release() // Always release, even on error
}
```

Also stop tracking clients in `leakedConnections`, which exists only to simulate the leak.

## Notes

- In this run, the first request after `reset` returned `200` and the second already returned `500`, instead of two successes. The cause was not verified.
- The high 500 count (~449 in 15 min) suggests other traffic, such as tests or a loop, is hitting the endpoint and may hold one of the 2 connections.
- Line references in `prompt.md` (`main.ts:51`, `main.ts:80`) are outdated; the current lines are 52 and 84.
- Data was collected by querying the Prometheus, Loki and Tempo APIs directly, because the `grafana-local` MCP server was not yet connected in the session.
