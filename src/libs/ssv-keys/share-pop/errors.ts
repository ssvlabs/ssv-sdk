import { SSVKeysException } from '../exceptions/base';

/**
 * Verification stages, in the order they run. `context` covers caller-supplied
 * registration context (owner, nonce, domain, operator IDs) that is malformed
 * before the payload is read; the other five are the ordered proof checks.
 */
export type SharePoPStep =
  | 'context'
  | 'length'
  | 'encoding'
  | 'signature'
  | 'reconstruction'
  | 'proof';

export interface SharePoPErrorDetails {
  operatorId?: bigint;
  shareIndex?: number;
  expectedLength?: number;
  actualLength?: number;
}

/**
 * A PoP payload or its context failed verification. The message names the
 * stage and, where one applies, the operator; it never carries key material
 * beyond public values.
 */
export class SharePoPVerificationError extends SSVKeysException {
  public failedStep: SharePoPStep;
  public operatorId?: bigint;
  public shareIndex?: number;
  public expectedLength?: number;
  public actualLength?: number;

  constructor(
    failedStep: SharePoPStep,
    detail: string,
    details: SharePoPErrorDetails = {},
  ) {
    const where =
      details.operatorId === undefined
        ? ''
        : ` (operator ${details.operatorId}${
            details.shareIndex === undefined
              ? ''
              : `, share ${details.shareIndex}`
          })`;
    super(
      `Share proof of possession check failed at the ${failedStep} step${where}: ${detail}`,
    );
    this.failedStep = failedStep;
    if (details.operatorId !== undefined) this.operatorId = details.operatorId;
    if (details.shareIndex !== undefined) this.shareIndex = details.shareIndex;
    if (details.expectedLength !== undefined) {
      this.expectedLength = details.expectedLength;
    }
    if (details.actualLength !== undefined) {
      this.actualLength = details.actualLength;
    }
  }
}

/** sharesData fits neither layout for the given operator count. */
export class SharesLayoutError extends SSVKeysException {
  public operatorCount: number;
  public actualLength: number;
  public legacyLength: number;
  public popLength: number;

  constructor(operatorCount: number, actualLength: number) {
    const legacyLength = 96 + 304 * operatorCount;
    const popLength = 96 + 400 * operatorCount;
    super(
      `Invalid shares length for ${operatorCount} operators: got ${actualLength} bytes, want ${legacyLength} (legacy layout) or ${popLength} (PoP layout)`,
    );
    this.operatorCount = operatorCount;
    this.actualLength = actualLength;
    this.legacyLength = legacyLength;
    this.popLength = popLength;
  }
}
