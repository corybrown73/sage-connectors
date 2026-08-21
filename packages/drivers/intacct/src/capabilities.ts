/**
 * TIER 1 — Sage Intacct. Cloud, REST, no customer-side install.
 *
 * REST API reached GA in 2025 R1; the XML gateway still works but Sage has
 * stopped adding objects to it, so new work targets REST. Everything here is
 * synchronous: submit a timecard, learn its fate in the same call.
 *
 * This is the reference implementation. If a design decision looks awkward
 * here it is probably wrong; if it looks easy here, check it against the
 * Sage 300 CRE manifest before believing it.
 */
import type { ConnectionCapabilities } from '@sage-connectors/core';

export const INTACCT_CAPABILITIES: Omit<
  ConnectionCapabilities,
  'connectionId' | 'companies' | 'online' | 'lastSeenAt'
> = {
  product: 'intacct',
  tier: 1,
  transport: 'direct',
  objects: [
    { kind: 'job', access: 'read' },
    { kind: 'costCode', access: 'read' },
    { kind: 'costType', access: 'read' },
    { kind: 'employee', access: 'read' },
    { kind: 'equipment', access: 'read', notes: 'Construction module only.' },
    { kind: 'vendor', access: 'read' },
    { kind: 'customer', access: 'read' },
    {
      kind: 'timecard',
      access: 'write',
      writeMode: 'sync',
      requiredOnWrite: ['employeeRef', 'jobRef', 'workDate', 'hours'],
    },
    {
      kind: 'directCost',
      access: 'write',
      writeMode: 'sync',
      requiredOnWrite: ['jobRef', 'costCodeRef', 'transactionDate'],
    },
    {
      kind: 'apInvoice',
      access: 'write',
      writeMode: 'sync',
      requiredOnWrite: ['vendorRef', 'invoiceNumber', 'invoiceDate', 'amount'],
    },
  ],
};
