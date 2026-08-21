/**
 * Capability negotiation.
 *
 * Sage products differ so widely that "can I write an AP invoice here?" has
 * no universal answer. Rather than let callers discover this by failing, every
 * connection publishes a manifest up front. The MCP layer turns this into tool
 * availability, so the model never attempts a write against a read-only ODBC
 * connection and then improvises.
 *
 * This mirrors how the GoCanvas MCP surfaces `describe_account`: state the
 * shape of the world before anyone acts on it.
 */

import type { ObjectKind, SageProduct } from './domain.js';

export type Access = 'none' | 'read' | 'write' | 'readWrite';

/**
 * How a write physically reaches Sage. Determines which `WriteJobState`s a
 * batch can pass through, and what the UI must tell the customer to do.
 */
export type WriteMode =
  /** Driver calls an API and learns the outcome inline. Tier 1/2. */
  | 'sync'
  /** Driver calls in-process COM/SDK on the customer's box. Tier 3. */
  | 'agentSync'
  /** Driver emits a file; a human runs Sage's importer. Tier 4. */
  | 'stagedFile'
  | 'none';

export interface ObjectCapability {
  kind: ObjectKind;
  access: Access;
  /** Required whenever access includes write. */
  writeMode?: WriteMode;
  /**
   * Canonical field paths this product rejects a write without. Drives
   * pre-flight validation so we fail in our UI, not three hours later in
   * somebody's payroll import log.
   */
  requiredOnWrite?: string[];
  /** Canonical fields this product cannot represent. Set, don't silently drop. */
  unsupportedFields?: string[];
  /** Operator-facing explanation, especially for `access: 'none'`. */
  notes?: string;
}

export type Transport =
  /** Cloud-to-cloud HTTPS. No customer-side install. */
  | 'direct'
  /** Through the relay to an on-prem agent dialling out over 443. */
  | 'agent';

export interface ConnectionCapabilities {
  connectionId: string;
  product: SageProduct;
  /** 1 cloud API | 2 on-prem API | 3 on-prem code-only | 4 on-prem no API. */
  tier: 1 | 2 | 3 | 4;
  transport: Transport;
  /** Product version if detectable — drives per-version driver quirks. */
  productVersion?: string;
  /** Companies/entities/datasets reachable on this connection. */
  companies: { id: string; name: string }[];
  objects: ObjectCapability[];
  /**
   * True when the agent has checked in recently. Tier 2-4 connections are
   * only as available as the machine in the customer's server closet.
   */
  online: boolean;
  lastSeenAt?: string;
}

/** Lookup helper; returns 'none' for unlisted kinds rather than undefined. */
export function accessFor(
  caps: ConnectionCapabilities,
  kind: ObjectKind,
): Access {
  return caps.objects.find((o) => o.kind === kind)?.access ?? 'none';
}

export function canRead(caps: ConnectionCapabilities, kind: ObjectKind): boolean {
  const a = accessFor(caps, kind);
  return a === 'read' || a === 'readWrite';
}

export function canWrite(caps: ConnectionCapabilities, kind: ObjectKind): boolean {
  const a = accessFor(caps, kind);
  return a === 'write' || a === 'readWrite';
}
