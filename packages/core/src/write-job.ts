/**
 * The write contract.
 *
 * The single most important decision in this platform: **a write is a job,
 * never a return value.** On Intacct a timecard post confirms in
 * milliseconds. On Sage 300 CRE it becomes an import file that a controller
 * runs tomorrow morning. A `postTimecards()` that returns a record id would
 * be telling the truth on one product and lying on the other.
 *
 * So everything mutating goes through this state machine, and cloud drivers
 * simply move through it fast. Retrofitting this later would mean breaking
 * every caller, every tool contract, and every stored record.
 */

import type { SageRef, WritableRecord } from './domain.js';

/**
 * Where a batch is in its life.
 *
 * Two distinct human gates exist and they are not the same gate:
 *   - `pendingApproval` is *our* gate — a GoCanvas-side reviewer signs off
 *     before anything leaves the platform.
 *   - `awaitingErpImport` is *their* gate — the file is sitting on the
 *     customer's server and a controller has not run Sage's importer yet.
 * Collapsing these two into one "pending" is how you end up unable to answer
 * "so is it in Sage or not?", which is the only question anyone ever asks.
 */
export type WriteJobState =
  | 'draft'
  | 'pendingApproval'
  | 'approved'
  | 'dispatching'
  | 'awaitingErpImport'
  | 'posted'
  | 'rejected'
  | 'failed';

/** States from which nothing further will happen without new input. */
export const TERMINAL_STATES: readonly WriteJobState[] = [
  'posted',
  'rejected',
] as const;

export function isTerminal(state: WriteJobState): boolean {
  return TERMINAL_STATES.includes(state);
}

/**
 * A single record's outcome within a batch.
 *
 * Batches are partially acceptable: Sage payroll imports routinely take 47 of
 * 50 rows and reject 3. Modelling outcome per row rather than per batch is
 * what makes "fix these three and resubmit" possible.
 */
export interface WriteItemResult {
  /** Index into the batch's `records`, so callers can correlate. */
  index: number;
  state: 'posted' | 'rejected' | 'pending';
  /** Assigned by Sage once posted. Absent until then. */
  postedRef?: SageRef;
  /** Verbatim Sage error text. Not interpreted, not prettified. */
  errorMessage?: string;
  errorCode?: string;
}

export interface WriteBatch {
  /** Our id, generated before dispatch. */
  batchId: string;
  connectionId: string;
  records: WritableRecord[];
  /**
   * Caller-supplied stable key. Replaying the same idempotencyKey must never
   * double-post — non-negotiable when the transport is a WebSocket to a
   * machine in a closet that can drop mid-write.
   */
  idempotencyKey: string;
  submittedBy: string;
  submittedAt: string;
}

export interface WriteJob {
  batchId: string;
  connectionId: string;
  state: WriteJobState;
  createdAt: string;
  updatedAt: string;

  /** Set once a human clears our gate. */
  approvedBy?: string;
  approvedAt?: string;

  results: WriteItemResult[];

  /**
   * Tier 4 only. Where the driver put the import file and what the customer
   * has to do with it. Surfacing the literal path and menu command is the
   * difference between a support ticket and a self-service integration.
   */
  erpImport?: {
    filePath: string;
    format: 'csv' | 'txt' | 'xml';
    /** e.g. "Job Cost > Tools > Import Direct Costs" */
    instructions: string;
  };

  /** Populated in `failed`; `failed` is retryable, `rejected` is not. */
  failureReason?: string;
  attempts: number;
}
