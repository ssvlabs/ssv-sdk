import { SSVKeysException } from '../exceptions/base';
import { KeySharesItem } from '../KeyShares/KeySharesItem';
import { ShareCreationNetworkName, ShareNetwork } from './networks';
export interface CreateSharesOperator {
    /** Positive safe integer (the payload carries IDs as numbers). */
    id: number | bigint;
    /** Base64 of the operator's RSA public key PEM, as registered. */
    operatorKey: string;
}
export interface CreateSharesArgs {
    /** 0x-prefixed 32-byte BLS secret key of the validator. */
    validatorSecretKey: string;
    /** Any order; the payload uses ascending operator IDs. */
    operators: ReadonlyArray<CreateSharesOperator>;
    /** The registering owner (for a Safe or wrapper, that contract). */
    ownerAddress: string;
    /** The owner's current registration nonce. */
    nonce: number;
    network: ShareCreationNetworkName;
}
/**
 * Share creation failed before a payload existed. The message names the step
 * and, where one applies, the operator; it never carries key material.
 */
export declare class ShareCreationError extends SSVKeysException {
    step: string;
    operatorId?: number;
    constructor(step: string, detail: string, operatorId?: number);
}
/**
 * Creation for an already selected table entry. Shared by `createShares`
 * (selection by name) and the SDK instance's `generateKeyShares` (selection
 * by chain ID and setter). Not exported from the package.
 *
 * Splits the key into fresh shares at the exact operator IDs, encrypts each
 * share for its operator, signs σ and every proof over the actual ciphertext
 * bytes, assembles the PoP layout and verifies it fully before returning.
 * Share secrets stay inside this call.
 */
export declare const createSharesFor: (network: ShareNetwork, args: unknown) => Promise<KeySharesItem>;
/**
 * Create the shares of one validator key for a cluster, in the PoP layout, for
 * a named network: split, encrypt, sign, assemble and verify in one call. This
 * is the only code that signs share proofs. It returns a verified
 * `KeySharesItem`: `payload.{publicKey, operatorIds, sharesData}` and the
 * owner, nonce, chain ID and contract it was signed for in `data`. No share
 * secret leaves the call.
 */
export declare function createShares(args: CreateSharesArgs): Promise<KeySharesItem>;
