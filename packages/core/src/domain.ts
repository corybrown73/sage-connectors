/**
 * Canonical domain model.
 *
 * Every Sage product names these things differently and stores them
 * differently. This is the one shape the rest of the platform speaks;
 * drivers translate at the edge. Nothing above the driver layer is
 * allowed to know what "AR0032" or "JCM_Job" means.
 *
 * Scope note: this model is deliberately job-cost shaped, not general-ledger
 * shaped. GoCanvas collects field work — hours, materials, equipment against
 * a job — so that is what we model well. General ledger, AR and financial
 * reporting are explicitly out of scope; a driver must not invent them.
 */

/** Which Sage product a record came from. */
export type SageProduct =
  | 'intacct'
  | 'sage300-erp'
  | 'sage300-cre'
  | 'sage100'
  | 'sage100-contractor'
  | 'sage50-us'
  | 'sage200'
  | 'sage-x3';

/**
 * Identity of a record on the Sage side.
 *
 * `nativeId` is whatever the source calls a primary key and is the only
 * value safe to send back to Sage. It is NOT stable across products, and in
 * Sage 300 CRE it is frequently a composite of padded fixed-width strings —
 * so it is a string here, always, and must never be parsed or arithmetic'd.
 */
export interface SageRef {
  product: SageProduct;
  /** Sage-side primary key, verbatim. Opaque. Never parse this. */
  nativeId: string;
  /** Company / entity / dataset the record lives in. */
  companyId: string;
  /** Human-facing code an end user would recognise, e.g. "24-118". */
  code?: string;
}

/** Base every canonical record shares. */
export interface CanonicalRecord {
  ref: SageRef;
  /** When this copy was read out of Sage. */
  fetchedAt: string;
  /**
   * Untouched source payload, for debugging and for fields we do not model.
   * Never promoted into business logic — if something here matters, model it.
   */
  raw?: unknown;
}

export type JobStatus = 'active' | 'inactive' | 'closed' | 'unknown';

/** A project / job / contract. The anchor for all field-collected cost. */
export interface Job extends CanonicalRecord {
  kind: 'job';
  name: string;
  status: JobStatus;
  customerRef?: SageRef;
  /** Only some products expose these; absence is not zero. */
  addressLine?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

/**
 * A cost code within a job.
 *
 * Critical modelling decision: in Sage 300 CRE and Sage 100 Contractor cost
 * codes are scoped *per job*, not global. Treating them as a flat global list
 * is the single most common integration bug in this space — it silently posts
 * cost to the wrong job's code. `jobRef` is therefore required, and drivers
 * for products with genuinely global codes must synthesise the pairing rather
 * than the other way round.
 */
export interface CostCode extends CanonicalRecord {
  kind: 'costCode';
  jobRef: SageRef;
  description: string;
  status: JobStatus;
}

/** Labor / material / equipment / subcontract / other. */
export type CostTypeClass =
  | 'labor'
  | 'material'
  | 'equipment'
  | 'subcontract'
  | 'other';

export interface CostType extends CanonicalRecord {
  kind: 'costType';
  description: string;
  classification: CostTypeClass;
  /** Present when the product scopes cost types per job (300 CRE does). */
  jobRef?: SageRef;
}

export interface Employee extends CanonicalRecord {
  kind: 'employee';
  firstName: string;
  lastName: string;
  active: boolean;
  /** Never populated for payroll-restricted connections. Do not require it. */
  email?: string;
  /** Trade / craft / union class, where the product tracks one. */
  craftCode?: string;
}

export interface Equipment extends CanonicalRecord {
  kind: 'equipment';
  description: string;
  active: boolean;
  /** Current meter reading, if tracked. Units are product-defined. */
  meterReading?: number;
}

export interface Vendor extends CanonicalRecord {
  kind: 'vendor';
  name: string;
  active: boolean;
}

export interface Customer extends CanonicalRecord {
  kind: 'customer';
  name: string;
  active: boolean;
}

/**
 * One employee, one day, one job/cost-code/cost-type bucket, N hours.
 *
 * Deliberately one row per bucket rather than a nested day structure: every
 * Sage payroll import in this space is row-oriented, and flattening late
 * loses the ability to reject a single bad row.
 */
export interface Timecard {
  kind: 'timecard';
  employeeRef: SageRef;
  jobRef: SageRef;
  costCodeRef: SageRef;
  costTypeRef?: SageRef;
  /** ISO date, no time component. The work date, not the submission date. */
  workDate: string;
  hours: number;
  /** Regular / overtime / doubletime. Product decides the native mapping. */
  payType: 'regular' | 'overtime' | 'doubletime';
  equipmentRef?: SageRef;
  notes?: string;
}

/** Non-labor cost against a job — materials, equipment usage, misc. */
export interface DirectCost {
  kind: 'directCost';
  jobRef: SageRef;
  costCodeRef: SageRef;
  costTypeRef: SageRef;
  transactionDate: string;
  /** Units consumed. Amount is units * unitCost unless amount is set. */
  units?: number;
  unitCost?: number;
  amount?: number;
  vendorRef?: SageRef;
  description?: string;
}

export interface APInvoice {
  kind: 'apInvoice';
  vendorRef: SageRef;
  invoiceNumber: string;
  invoiceDate: string;
  amount: number;
  jobRef?: SageRef;
  description?: string;
}

/** Everything the platform can read out of Sage. */
export type ReadableRecord =
  | Job
  | CostCode
  | CostType
  | Employee
  | Equipment
  | Vendor
  | Customer;

/** Everything the platform can write into Sage. */
export type WritableRecord = Timecard | DirectCost | APInvoice;

export type ObjectKind = (ReadableRecord | WritableRecord)['kind'];
