import { SSVKeysException } from '../exceptions/base';
/**
 * Verification stages, in the order they run. `context` covers caller-supplied
 * registration context (owner, nonce, domain, operator IDs) that is malformed
 * before the payload is read; the other five are the ordered proof checks.
 */
export type SharePoPStep = 'context' | 'length' | 'encoding' | 'signature' | 'reconstruction' | 'proof';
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
export declare class SharePoPVerificationError extends SSVKeysException {
    failedStep: SharePoPStep;
    operatorId?: bigint;
    shareIndex?: number;
    expectedLength?: number;
    actualLength?: number;
    constructor(failedStep: SharePoPStep, detail: string, details?: SharePoPErrorDetails);
}
/** sharesData fits neither layout for the given operator count. */
export declare class SharesLayoutError extends SSVKeysException {
    operatorCount: number;
    actualLength: number;
    legacyLength: number;
    popLength: number;
    constructor(operatorCount: number, actualLength: number);
}
