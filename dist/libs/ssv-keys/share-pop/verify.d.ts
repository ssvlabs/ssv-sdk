import { ParsedSharesData } from './codec';
import { SharePoPContextInput, SharePoPRegistration } from './context';
import { SharePoPStep } from './errors';
/** The five checks, in the order they run (as in the node handler). */
export declare const SHARE_POP_STEPS: readonly SharePoPStep[];
export interface SharePoPVerified {
    layout: 'pop';
    /** Every stage that ran and passed. */
    steps: readonly SharePoPStep[];
    operatorIds: readonly bigint[];
    registration: SharePoPRegistration;
    parsed: ParsedSharesData;
}
/**
 * Step 2 (node `CheckEncodings`): PK, every PK_i in order, σ, every π_i in
 * order. The first bad element is reported.
 */
export declare const checkEncodings: (validatorPublicKey: Uint8Array, parsed: ParsedSharesData, operatorIds: readonly bigint[]) => void;
/**
 * Step 3: σ by the validator key over `${EIP-55 owner}:${nonce mod 65,536}`,
 * through the same helper as the legacy layout.
 */
export declare const verifyRegistrationSignature: (registration: SharePoPRegistration, signature: Uint8Array) => Promise<void>;
/**
 * Step 4 (node `ValidateSharePublicKeys`): the share keys are evaluations at
 * the operator IDs of one polynomial of degree exactly quorum - 1 whose value
 * at 0 is PK. The first quorum - 1 shares must not reconstruct PK; with each
 * later share they must.
 */
export declare const validateSharePublicKeys: (validatorPublicKey: Uint8Array, operatorIds: readonly bigint[], sharePublicKeys: readonly Uint8Array[]) => void;
/** Step 5 (node `VerifyProofs`): Verify(PK_i, m_i, π_i) for every i, in order. */
export declare const verifyProofs: (registration: SharePoPRegistration, operatorIds: readonly bigint[], parsed: ParsedSharesData) => void;
/**
 * Full ordered verification of a PoP payload against its registration
 * context: length, encodings, σ, reconstruction, proofs. Inputs are copied
 * before the first await, so later caller mutation cannot change the verdict.
 * Resolves only when every stage passed; rejects with a
 * `SharePoPVerificationError` naming the first failed stage.
 */
export declare function verifySharePoP(sharesData: string | Uint8Array, context: SharePoPContextInput): Promise<SharePoPVerified>;
