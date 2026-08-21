# sage-connectors

GoCanvas ↔ Sage integration platform.

Moves field-collected cost — labor hours, materials, equipment usage — from
GoCanvas into whichever Sage product a customer runs, and pushes jobs, cost
codes and employees back out to the field as GoCanvas reference data.

Start with **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — it records why
this is built as an integration platform with an MCP surface on top, rather
than as an MCP server.

## Layout

```
packages/core/src/
  domain.ts        canonical model — Job, CostCode, Timecard, DirectCost, …
  capability.ts    per-connection capability negotiation
  write-job.ts     the async write state machine
  driver.ts        the four-method SPI every Sage product plugs into

packages/drivers/
  intacct/         Tier 1 — cloud REST, sync writes
  sage300-webapi/  Tier 2 — on-prem REST/OData, via agent
  sage100-boi/     Tier 3 — in-process COM/BOI, via agent
  sage300cre/      Tier 4 — ODBC reads, file-import writes
```

The four `capabilities.ts` manifests are the load-bearing part: they show one
interface absorbing everything from a cloud REST API to a Pervasive database
with no API at all. Read them side by side before changing the SPI.

## Status

Contracts and capability manifests only — no driver implementations yet.
`npm run typecheck` is the current test.

## Develop

```bash
npm install
npm run typecheck
```
