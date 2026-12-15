import { SSVKeysException } from '../exceptions/base';
/**
 * Registration metadata: the four values a PoP payload was signed for.
 * Same names and types on a `createShares` item (`item.data`) and on a
 * `generateKeyShares` payload (`payload.registration`).
 */
export interface ShareRegistrationMetadata {
    /** EIP-55. */
    ownerAddress: string;
    /** Logical owner nonce, a nonnegative safe integer (not wrapped). */
    ownerNonce: number;
    /** Positive safe integer. */
    chainId: number;
    /** The SSVNetwork setter, EIP-55. */
    contractAddress: string;
}
export declare const SHARE_REGISTRATION_FIELDS: readonly ["ownerAddress", "ownerNonce", "chainId", "contractAddress"];
/** A metadata envelope is present but invalid or incomplete. */
export declare class ShareMetadataError extends SSVKeysException {
}
/** Checks a present envelope; never fills a missing field. */
export declare const normalizeShareMetadata: (value: unknown) => ShareRegistrationMetadata;
/**
 * Payload form: a payload without an own `registration` field is bare
 * (`undefined`); an own `registration` with any value, `undefined` included,
 * must be a complete, valid envelope.
 */
export declare const readPayloadMetadata: (payload: unknown) => ShareRegistrationMetadata | undefined;
/**
 * Item form: the envelope opens when `data` has an own `chainId` or
 * `contractAddress` field, whatever its value; all four values are then
 * required. `KeySharesData` declares both without an initializer, so SDK
 * items without them (legacy files) carry no such field and stay bare.
 * Layout-agnostic: callers decide what an item without the envelope means for
 * its layout.
 */
export declare const readItemMetadata: (item: unknown) => ShareRegistrationMetadata | undefined;
/** One checked, owned snapshot of a metadata-bearing item or payload. */
export interface SharePoPSnapshot {
    metadata: ShareRegistrationMetadata;
    sharesData: Uint8Array;
    /** Accepted as is by `verifySharePoP`. */
    context: {
        chainId: bigint;
        contractAddress: string;
        ownerAddress: string;
        ownerNonce: bigint;
        validatorPublicKey: string;
        /** Payload order. */
        operatorIds: bigint[];
    };
}
/** `undefined` for a bare payload; throws on an invalid envelope or payload. */
export declare const snapshotPayload: (payload: unknown) => SharePoPSnapshot | undefined;
/**
 * `undefined` for an item without the envelope; throws on an invalid
 * envelope, or when `data.publicKey` / `data.operators` disagree with the
 * payload.
 */
export declare const snapshotItem: (item: unknown) => SharePoPSnapshot | undefined;
