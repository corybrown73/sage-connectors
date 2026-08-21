/**
 * TIER 2 — Sage 300 ERP (Accpac). On-prem, but with a real API.
 *
 * Recent releases ship a REST/OData Web API, self-documented via Swagger on
 * the server and addressed per company database, using Basic auth. The catch
 * is purely reachability: it binds to the LAN and by default only accepts
 * connections from the local machine. So the driver is a thin HTTP
 * pass-through — it just runs *inside the agent*, on the customer's network.
 *
 * Worth noting what this tier proves: transport and protocol are independent
 * axes. "On-prem" does not have to mean "no API", and conflating the two is
 * what pushes teams into unnecessary COM automation.
 */
import type { ConnectionCapabilities } from '@sage-connectors/core';

export const SAGE300_ERP_CAPABILITIES: Omit<
  ConnectionCapabilities,
  'connectionId' | 'companies' | 'online' | 'lastSeenAt'
> = {
  product: 'sage300-erp',
  tier: 2,
  transport: 'agent',
  objects: [
    { kind: 'job', access: 'read', notes: 'Project & Job Costing module.' },
    { kind: 'costCode', access: 'read' },
    { kind: 'costType', access: 'read' },
    { kind: 'employee', access: 'read' },
    { kind: 'equipment', access: 'none', notes: 'No equipment register in core PJC.' },
    { kind: 'vendor', access: 'read' },
    { kind: 'customer', access: 'read' },
    {
      kind: 'timecard',
      access: 'write',
      writeMode: 'sync',
      requiredOnWrite: ['employeeRef', 'jobRef', 'costCodeRef', 'workDate', 'hours'],
    },
    {
      kind: 'directCost',
      access: 'write',
      writeMode: 'sync',
      requiredOnWrite: ['jobRef', 'costCodeRef', 'costTypeRef', 'transactionDate'],
    },
    { kind: 'apInvoice', access: 'write', writeMode: 'sync' },
  ],
};
