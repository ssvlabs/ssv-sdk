/** Registration context a PoP payload is verified against. */
export interface SharePoPContextInput {
    chainId: number | bigint;
    /** The SSVNetwork proxy the registration is sent to (the setter). */
    contractAddress: string;
    ownerAddress: string;
    /** Logical owner nonce; signed modulo 65,536. */
    ownerNonce: number | bigint;
    validatorPublicKey: string | Uint8Array;
    /** In payload order. */
    operatorIds: ReadonlyArray<number | bigint>;
}
/** Checked, lossless snapshot of the registration fields. */
export interface SharePoPRegistration {
    chainId: bigint;
    contract: Uint8Array;
    contractAddress: string;
    owner: Uint8Array;
    ownerAddress: string;
    /** Logical nonce. */
    ownerNonce: bigint;
    /** ownerNonce mod 65,536. */
    nonce: number;
    validatorPublicKey: Uint8Array;
}
/**
 * Exact unsigned 64-bit conversion. JS numbers must be safe integers so that a
 * value is never rounded; bigints are taken as they are.
 */
export declare const toUint64: (value: unknown, what: string, min?: bigint) => bigint;
export declare const toOperatorId: (value: number | bigint) => bigint;
/** The owner nonce as signed in σ and in every proof: nonce mod 65,536. */
export declare const wrapOwnerNonce: (ownerNonce: number | bigint) => number;
export declare const normalizeRegistration: (input: Omit<SharePoPContextInput, "operatorIds">) => SharePoPRegistration;
/** Positive uint64 IDs, a supported committee size, no duplicates (node `validateOperators`). */
export declare const normalizeOperatorIds: (operatorIds: ReadonlyArray<number | bigint>) => bigint[];
