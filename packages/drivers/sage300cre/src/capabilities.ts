/**
 * TIER 4 — Sage 300 CRE (Timberline). The hard case, and the one that
 * dictated the whole design.
 *
 * Runs on Pervasive / Actian Zen with no web API of any kind. Reads come
 * through the "Timberline Data" ODBC driver. Writes are not programmatic at
 * all: the supported path is to generate an import file and let a human run
 * Sage's own importer (Job Cost > Tools > Import Direct Costs, Payroll >
 * Tools > Import Time). Every serious product in this lane — Workyard,
 * Rhumbix, Stampli — does exactly this.
 *
 * Three consequences worth internalising, because they are not negotiable:
 *
 *  1. Writes are `stagedFile`. There is a human between us and the ledger,
 *     always, and the delay is hours-to-days rather than milliseconds. This
 *     is the reason `submitWrite` returns a job.
 *  2. Cost codes are scoped per job, not global. `CostCode.jobRef` is
 *     required across the whole model because of this product.
 *  3. Reads and writes disagree about capability: we can read Payroll but
 *     cannot programmatically write it. A single read/write flag per
 *     connection could not express that — hence per-object access.
 */
import type { ConnectionCapabilities } from '@sage-connectors/core';

export const SAGE300_CRE_CAPABILITIES: Omit<
  ConnectionCapabilities,
  'connectionId' | 'companies' | 'online' | 'lastSeenAt'
> = {
  product: 'sage300-cre',
  tier: 4,
  transport: 'agent',
  objects: [
    { kind: 'job', access: 'read', notes: 'ODBC: JCM_MASTER__JOB.' },
    {
      kind: 'costCode',
      access: 'read',
      notes: 'Job-scoped. Always read with a jobRef; the global list is meaningless.',
    },
    { kind: 'costType', access: 'read' },
    {
      kind: 'employee',
      access: 'read',
      notes: 'Requires the ODBC user to have Payroll visibility; often withheld.',
    },
    { kind: 'equipment', access: 'read', notes: 'Equipment Cost module only.' },
    { kind: 'vendor', access: 'read' },
    { kind: 'customer', access: 'read' },
    {
      kind: 'timecard',
      access: 'write',
      writeMode: 'stagedFile',
      requiredOnWrite: ['employeeRef', 'jobRef', 'costCodeRef', 'workDate', 'hours', 'payType'],
      unsupportedFields: ['notes'],
      notes: 'Emits a Payroll time import file. A human runs Payroll > Tools > Import Time.',
    },
    {
      kind: 'directCost',
      access: 'write',
      writeMode: 'stagedFile',
      requiredOnWrite: ['jobRef', 'costCodeRef', 'costTypeRef', 'transactionDate', 'amount'],
      notes: 'Emits a Job Cost import file for Tools > Import Direct Costs.',
    },
    {
      kind: 'apInvoice',
      access: 'none',
      notes:
        'Out of scope for v1. AP import exists but is materially riskier than ' +
        'job cost and needs its own approval design.',
    },
  ],
};
