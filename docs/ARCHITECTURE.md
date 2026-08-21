# Sage Connectors — Architecture Decision Record

Status: **proposed** · Last updated: 2026-08-21

## Problem

GoCanvas collects field data — hours, materials, equipment, inspections —
against a job. That data has to land in the customer's accounting system.
Today it does not, because "Sage" is not one system, and most of the Sage
estate in construction and field service is on-prem behind a firewall with no
inbound connectivity.

## Decision 1 — Build an integration platform, expose MCP on top of it

**Not** an MCP server with an integration bolted underneath.

The hard majority of this work is not MCP: connectivity to on-prem, four
driver protocols, the canonical model, field mapping, the approval queue,
idempotency, credential vaulting, tenant isolation. That is an integration
platform. MCP is a thin adapter over the same internal API — cheap if the core
is headless from the start, a rewrite if it is not.

The constraint that settles it: **the sync path must not run through an LLM.**
Payroll hours cannot flow through something that may hallucinate a cost code.
Scheduled syncs and posting are deterministic code.

Three consumers of one core:

| Layer | Consumer | Agentic? |
|---|---|---|
| Sync engine | Scheduler — nightly refresh, submission posting | No, ever |
| Product UI | Customer — connect, map, approve | No |
| MCP server | Claude — onboarding, mapping, diagnosis, exceptions | Yes, human-gated |

MCP's highest-value job is **onboarding**. Every ERP integration dies in the
same place: a consultant spending weeks mapping one customer's cost-code
structure to our schema. That work is consultative, per-customer, and
unautomatable by conventional code — and it is exactly the shape of problem an
agent is good at.

## Decision 2 — Four tiers, one driver SPI

| Tier | Products | Reach | Write path |
|---|---|---|---|
| 1 | Intacct, Sage Accounting, 200, X3 cloud | Direct HTTPS | REST, sync |
| 2 | Sage 300 ERP (Accpac) | LAN-only HTTP, via agent | Web API REST/OData, sync |
| 3 | Sage 100, Sage 50 US/CA, Sage 500 | In-process on Windows, via agent | COM / BOI / SDK |
| 4 | **Sage 300 CRE (Timberline)** | ODBC + file drop, via agent | Sage's own importer, human-run |

Tier 4 dictated the design. Sage 300 CRE runs on Pervasive/Actian Zen with no
web API. Reads use the "Timberline Data" ODBC driver; writes are generated
import files a controller runs from Sage's menus.

Transport and protocol are **independent axes**. On-prem does not imply no API
(Tier 2 disproves it). Conflating them pushes teams into unnecessary COM work.

See `packages/core/src/driver.ts` for the SPI and
`packages/drivers/*/src/capabilities.ts` for how each tier declares itself.

## Decision 3 — A write is a job, never a return value

On Intacct a timecard post confirms in milliseconds. On Sage 300 CRE it
becomes a file someone runs tomorrow. A `postTimecards()` returning a record
id would be truthful on one product and a lie on the other.

So every mutation goes through `WriteJob`, and fast drivers simply traverse the
state machine quickly. Two distinct human gates, never collapsed:

- `pendingApproval` — **our** gate; a GoCanvas reviewer signs off.
- `awaitingErpImport` — **their** gate; the file is on the customer's server
  and nobody has run the importer yet.

Collapsing these leaves you unable to answer "is it in Sage or not?", which is
the only question anyone asks.

Outcomes are tracked **per row**, not per batch: Sage payroll imports routinely
accept 47 of 50 rows. Per-row outcome is what makes "fix these three and
resubmit" possible.

## Decision 4 — Writes are always staged for human approval

Uniform across all tiers. It matches Tier 4's reality anyway, and controllers
will not let a cloud app write to their ledger unattended. One write path
everywhere is also materially less state machine to test.

## Decision 5 — The agent dials out

The on-prem agent opens an outbound WSS connection on 443 to our relay. No
inbound ports, no VPN, no static IP, no firewall ticket. Pairing via
short-lived claim code.

Tiers 1–2 need only a Node worker. **Tier 3 forces a .NET host** — BOI and the
Sage 50 SDK are in-process COM and must run on a box with Sage installed.
Budget for a signed Windows service, an update channel, and the support load
that comes with software on customer hardware.

## Sequencing — read direction first

Ship **Sage → GoCanvas Reference Data** (jobs, cost codes, cost types,
employees, equipment) before any write.

- Works on **all four tiers**, including Timberline, via ODBC alone
- Needs no write credentials; cannot corrupt a ledger
- Immediately visible: crews pick real job numbers on the Daily Field Report
  and Job Ticket instead of typing free text
- GoCanvas already exposes `write:reference_data` and
  `gocanvas_manage_reference_data`, so the loop closes today

Then add writes on proven plumbing. "Field data lands in Sage" sells far more
easily once "Sage data lands in the field" already works.

## Explicitly out of scope for v1

- General ledger, AR, and financial reporting. The model is job-cost shaped.
- Master-data maintenance in Sage. GoCanvas originates cost; it does not own
  vendors or customers. The SPI has no `update` or `delete` — this keeps a
  whole class of destructive bugs unreachable.
- AP invoice writes on Sage 300 CRE. Materially riskier than job cost; needs
  its own approval design.

## Open questions

1. Do we ship a local-only agent mode for design partners before the relay is
   built, or gate all pilots on the hosted path?
2. Which Sage 300 CRE versions must v1 support? ODBC schema drift between
   releases is the likeliest source of driver churn.
3. Does the approval queue live in the GoCanvas product UI, or standalone
   until the integration proves out?

## Sources

- [Sage Intacct Developer](https://developer.intacct.com/) ·
  [XML Web Services overview](https://developer.intacct.com/web-services/)
- [Sage 300 Web API Developer Reference](https://www.link247.com.au/LinkCustomerSupport/Framework/AttachmentView.aspx?AttachmentID=A27AD281-2F62-4958-A26E-75352F684985)
- [Sage 300 integration methods](https://satvasolutions.com/blog/sage-300-integration-guide)
- [Sage 300 CRE via Timberline Data ODBC](https://devitpl.com/application-development/integrate-sage-300-cre-with-asp-net-web-api-using-timberline-data-odbc-driver/)
- [AP automation options for Sage 300 CRE](https://www.stampli.com/resources/ap-automation-sage-300-cre-timberline/)
- [Field data to construction ERP](https://www.rhumbix.com/blog/sage-300-integration-guide-field-data-construction-erp)
- [Sage 100 Contractor REST API](https://www.eidynamics.com/Software/ProductInfo/S100CDIS/Sage100CloudConnectorRESTAPI)
- [Does Sage 50 have an API?](https://www.hyperext.com/sage-50-integration/does-sage-50-have-an-api-yes-heres-what-you-need-to-know/)
