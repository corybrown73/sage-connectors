/**
 * The driver SPI — the seam every Sage product plugs into.
 *
 * Four methods. The surface is small on purpose: it has to be implementable
 * over a REST API, an OData feed, an in-process COM call, and an ODBC cursor
 * paired with a file drop. Anything richer would be expressible on Intacct and
 * impossible on Timberline, and the abstraction would leak on day one.
 *
 * Note what is absent: no `update`, no `delete`, no transactions. GoCanvas
 * originates field cost; it does not maintain Sage master data. Keeping that
 * out of the SPI keeps a whole class of destructive bugs unreachable.
 */

import type { ConnectionCapabilities } from './capability.js';
import type { ObjectKind, ReadableRecord, SageRef } from './domain.js';
import type { WriteBatch, WriteJob } from './write-job.js';

export interface ConnectionContext {
  connectionId: string;
  companyId: string;
  /**
   * Resolved at call time from the vault, never persisted on the driver.
   * Drivers must treat this as read-once and must never log it.
   */
  credentials: Readonly<Record<string, string>>;
  signal?: AbortSignal;
}

export interface ListQuery {
  /** Only records changed since this ISO timestamp, where supported. */
  updatedSince?: string;
  /** Cost codes and cost types are job-scoped in several products. */
  jobRef?: SageRef;
  activeOnly?: boolean;
  limit?: number;
  cursor?: string;
}

export interface Page<T> {
  records: T[];
  /** Absent when the last page has been returned. */
  nextCursor?: string;
  /**
   * What this call actually touched. Reported honestly and passed all the way
   * up: a scanned sample must never be presented as a complete set.
   */
  scanned: { count: number; complete: boolean };
}

export interface SageDriver {
  readonly id: string;

  /**
   * Probe the connection and report what it can really do.
   *
   * Must reflect the live connection, not a hardcoded table — the same Sage
   * 300 CRE install answers differently depending on which modules are
   * licensed and whether the ODBC user can see Payroll.
   */
  describe(ctx: ConnectionContext): Promise<ConnectionCapabilities>;

  /**
   * Read master data out of Sage. Reject with `UnsupportedObjectError` when
   * `kind` is not readable rather than returning an empty page — an empty page
   * means "none exist", which is a different and much more misleading answer.
   */
  list(
    ctx: ConnectionContext,
    kind: ObjectKind,
    query: ListQuery,
  ): Promise<Page<ReadableRecord>>;

  /**
   * Hand a batch to Sage. Returns a job, never a posted id — see write-job.ts.
   * Must honour `batch.idempotencyKey`: re-submitting a key already seen
   * returns the existing job rather than posting twice.
   */
  submitWrite(ctx: ConnectionContext, batch: WriteBatch): Promise<WriteJob>;

  /** Current state of a previously submitted batch. */
  getWriteJob(ctx: ConnectionContext, batchId: string): Promise<WriteJob>;
}

export class UnsupportedObjectError extends Error {
  constructor(
    readonly driverId: string,
    readonly kind: ObjectKind,
    reason: string,
  ) {
    super(`${driverId} cannot handle ${kind}: ${reason}`);
    this.name = 'UnsupportedObjectError';
  }
}

/** Transport failed. Retryable — distinct from Sage refusing the data. */
export class ConnectionOfflineError extends Error {
  constructor(readonly connectionId: string, reason: string) {
    super(`connection ${connectionId} is unreachable: ${reason}`);
    this.name = 'ConnectionOfflineError';
  }
}
