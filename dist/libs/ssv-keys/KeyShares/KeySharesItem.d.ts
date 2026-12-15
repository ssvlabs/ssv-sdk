import { IKeySharesPartialData } from '../interfaces';
import { KeySharesData } from './KeySharesData/KeySharesData';
import { SSVKeysException } from '../exceptions/base';
import { KeySharesPayload } from './KeySharesData/KeySharesPayload';
import { ShareCreationNetworkName } from '../share-pop/networks';
import { ItemLayout } from '../share-pop/file';
export interface IKeySharesFromSignatureData {
    ownerAddress: string;
    ownerNonce: number;
    publicKey: string;
    /**
     * Required to verify PoP layout shares, ignored for the legacy layout: the
     * operator IDs in payload order (positive uint64 values; a JS number must be
     * a safe integer) and the network the proofs were made for, by name.
     */
    pop?: {
        operatorIds: ReadonlyArray<number | bigint>;
        network: ShareCreationNetworkName;
    };
}
/** The registration domain of PoP shares, from a trusted source only. */
export interface SharesDomain {
    chainId: number | bigint;
    contractAddress: string;
}
/** Verification context assembled for PoP shares. */
export interface SharesPoPContext {
    operatorIds: ReadonlyArray<number | bigint>;
    domain: SharesDomain;
}
/**
 * The operator count when `shares` (hex, with or without 0x) has the PoP
 * length of a supported committee size, otherwise undefined. No supported
 * PoP length is also a legacy length, so the layout needs no context.
 */
export declare const popOperatorCount: (shares: unknown) => number | undefined;
/**
 * The caller's named PoP context. Only `operatorIds` and a network name are
 * accepted: a chain ID or contract address can never be supplied, so proofs
 * are only checked against an entry of the SDK's network table.
 */
export declare const resolvePoPSelection: (pop: unknown) => SharesPoPContext;
/**
 * Full ordered verification of PoP shares (length, encodings, σ,
 * reconstruction, proofs) for the owner, logical nonce and domain. Rejects
 * with a `SharePoPVerificationError` naming the failed step. Not exported
 * from the package.
 */
export declare const verifyPoPShares: (shares: string, signatureData: Pick<IKeySharesFromSignatureData, "ownerAddress" | "ownerNonce" | "publicKey">, context: SharesPoPContext) => Promise<unknown>;
/**
 * Key shares file data interface.
 */
export declare class KeySharesItem {
    data: KeySharesData;
    payload: KeySharesPayload;
    error: SSVKeysException | undefined;
    constructor();
    /**
     * Validate shares signed for the owner and nonce. PoP layout shares (the
     * length of a supported committee size) get the full ordered check and
     * need `pop`; the legacy layout keeps its σ check and ignores `pop`.
     * Bytes of any other length are rejected at the length step.
     */
    validateSingleShares(shares: string, fromSignatureData: IKeySharesFromSignatureData): Promise<void>;
    /**
     * Build shares from bytes string and operators list length.
     * The layout follows from the length alone: 96 + 304n bytes (legacy) or
     * 96 + 400n bytes (PoP); any other length is rejected. Returns the n share
     * public keys (0x hex) and the n 256-byte ciphertexts at their fixed offsets
     * (base64), in both layouts.
     * @param bytes
     * @param operatorCount
     */
    buildSharesFromBytes(bytes: string, operatorCount: number): {
        sharesPublicKeys: string[];
        encryptedKeys: string[];
    };
    /**
     * Updates the current instance with partial data and payload, and validates.
     */
    update(data: IKeySharesPartialData): void;
    /**
     * Validate everything
     */
    validate(): void;
    /**
     * Stringify key shares to be ready for saving in file.
     *
     * A legacy or empty item keeps its unversioned shape. A PoP item is
     * serialized from its explicit schema fields only after a successful full
     * verification of the same contents (`createShares`, `fromJson`); it throws
     * when it was never verified or changed since.
     */
    toJson(): string;
    /**
     * Initialise from JSON or object data.
     */
    static fromJson(content: string | unknown): Promise<KeySharesItem>;
}
/** A PoP-layout item, or one recorded as verified PoP (whatever it holds now). */
export declare const isPoPKeySharesItem: (item: KeySharesItem) => boolean;
/**
 * Item reader shared by `KeySharesItem.fromJson` (no file version) and
 * `KeyShares.fromJson` (`expected` from the file version). Not exported from
 * the package. A PoP-layout item must carry the complete registration envelope
 * (owner, nonce, chain ID and contract) and is fully verified against it; on
 * success the verified contents are
 * recorded for the synchronous serializers. Every other item keeps the
 * existing reader path. Structured input is copied before the first await,
 * so the returned item shares no mutable reference with it. Failures are
 * stored in `error`, as before.
 */
export declare const readKeySharesItem: (content: string | unknown, expected?: {
    layout: Exclude<ItemLayout, "unknown">;
    version: string;
}) => Promise<KeySharesItem>;
export type IKeySharesItem = InstanceType<typeof KeySharesItem>;
