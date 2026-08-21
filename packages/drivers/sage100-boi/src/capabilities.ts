/**
 * TIER 3 — Sage 100. On-prem, no API, code-only.
 *
 * Sage 100 exposes the Business Object Interface (BOI) through COM, plus the
 * SOTAMAS90 ODBC DSN for reads. BOI is in-process: it must run on a machine
 * with Sage 100 installed, which forces a .NET host inside the agent rather
 * than the plain Node worker Tiers 1-2 need.
 *
 * `agentSync` rather than `sync` because although the COM call itself is
 * blocking, it is reached across the relay — so the caller still holds a job,
 * not a promise of an inline answer. This is exactly the case that would have
 * broken a synchronous SPI: the protocol is synchronous, the transport is not.
 */
import type { ConnectionCapabilities } from '@sage-connectors/core';

export const SAGE100_CAPABILITIES: Omit<
  ConnectionCapabilities,
  'connectionId' | 'companies' | 'online' | 'lastSeenAt'
> = {
  product: 'sage100',
  tier: 3,
  transport: 'agent',
  objects: [
    { kind: 'job', access: 'read', notes: 'Job Cost module; absent on some installs.' },
    { kind: 'costCode', access: 'read' },
    { kind: 'costType', access: 'read' },
    { kind: 'employee', access: 'read', notes: 'Requires Payroll module visibility.' },
    { kind: 'equipment', access: 'none' },
    { kind: 'vendor', access: 'read' },
    { kind: 'customer', access: 'read' },
    {
      kind: 'timecard',
      access: 'write',
      writeMode: 'agentSync',
      requiredOnWrite: ['employeeRef', 'jobRef', 'costCodeRef', 'workDate', 'hours'],
      notes: 'BOI PR_TimeTrackEntry. Fails if the payroll period is closed.',
    },
    {
      kind: 'directCost',
      access: 'write',
      writeMode: 'agentSync',
      requiredOnWrite: ['jobRef', 'costCodeRef', 'costTypeRef', 'transactionDate'],
    },
    { kind: 'apInvoice', access: 'write', writeMode: 'agentSync' },
  ],
};
