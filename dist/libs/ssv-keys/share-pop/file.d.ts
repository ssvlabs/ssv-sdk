import { SSVKeysException } from '../exceptions/base';
import { ShareRegistrationMetadata, SharePoPSnapshot } from './metadata';
/**
 * Keyshares file format of the PoP layout (file version v2.0.0).
 * Private to the SDK.
 *
 * - The SDK writes only `v2.0.0` files, whose items are in the PoP layout and
 *   record owner, nonce, chain ID and contract in `data`.
 * - `v1.1.0` and `v1.2.0` files are read as the legacy layout.
 * - A PoP item is serialized synchronously only from a record made when it
 *   was fully verified (`createShares`, `KeySharesItem.fromJson`,
 *   `KeyShares.fromJson`), and only while its current state still equals
 *   that record.
 */
export declare const POP_FILE_VERSION = "v2.0.0";
export declare const LEGACY_FILE_VERSIONS: readonly string[];
/** A keyshares file or item cannot be read, written or serialized as PoP. */
export declare class KeySharesFileError extends SSVKeysException {
}
export declare const LEGACY_WRITE_REFUSAL = "the SDK writes only v2.0.0 keyshares files in the PoP layout and no legacy keyshares; use @ssv-labs/ssv-sdk 1.1.1 for legacy keyshares";
export type ItemLayout = 'legacy' | 'pop' | 'unknown';
/**
 * The layout of a payload from its own fields: the byte length of
 * `sharesData` against the count of `operatorIds`. Never throws.
 */
export declare const payloadLayout: (payload: unknown) => ItemLayout;
export declare const itemLayout: (item: unknown) => ItemLayout;
/** The explicit schema of a `v2.0.0` file item. */
export interface PoPFileItem {
    data: {
        ownerNonce: number;
        ownerAddress: string;
        publicKey: string;
        operators: {
            id: number;
            operatorKey: string;
        }[] | null;
        chainId: number;
        contractAddress: string;
    };
    payload: {
        sharesData: string;
        publicKey: string;
        operatorIds: number[];
    };
}
/**
 * Copies operator entries into the explicit schema; their IDs must equal the
 * payload IDs in order.
 */
export declare const fileOperators: (operators: unknown, operatorIds: readonly bigint[]) => PoPFileItem["data"]["operators"];
/** The file item of a checked snapshot, with explicit fields only. */
export declare const fileItemOf: (snapshot: SharePoPSnapshot, operators: PoPFileItem["data"]["operators"]) => PoPFileItem;
export interface PreparedPoPItem {
    snapshot: SharePoPSnapshot;
    fileItem: PoPFileItem;
}
/**
 * Synchronous, owned snapshot of a PoP item (an item instance or a `{ data,
 * payload }` object) and its explicit file item. Throws for any layout other
 * than PoP, a missing or invalid envelope, or inconsistent fields. Does not
 * verify; callers pass `snapshot` to `verifySharePoP`.
 */
export declare const preparePoPItem: (item: unknown) => PreparedPoPItem;
/** Records the file item of a fully verified item. */
export declare const recordVerifiedItem: (item: object, fileItem: PoPFileItem) => void;
/** Records a freshly created item; its fields are the verified ones. */
export declare const recordCreatedItem: (item: object) => void;
export declare const hasVerificationRecord: (item: object) => boolean;
/**
 * The verified file item, when the item's current state still equals the
 * record; throws otherwise. Synchronous.
 */
export declare const verifiedFileItem: (item: object) => PoPFileItem;
/**
 * One owned deep copy of caller-supplied structured input, taken
 * synchronously at the entry of an async reader, writer or validator so that
 * caller mutation while it is pending, or after it returns, reaches neither
 * its checks nor its result. Own string-keyed fields are copied with their
 * enumerability (an accessor is read once); prototypes are kept, so own versus
 * inherited presence of metadata fields is unchanged; arrays, Buffers, typed
 * arrays, ArrayBuffers, Dates, RegExps, Maps and Sets are copied; functions,
 * promises and weak collections are kept as they are. A verification record
 * of a copied object carries over to its copy. Primitives, strings included,
 * are already owned.
 */
export declare const ownedInput: <T>(value: T) => T;
/** True when a writer-supplied owner or nonce differs from recorded metadata. */
export declare const writerContextProblem: (metadata: ShareRegistrationMetadata, index: number, ownerAddress: unknown, nonce: unknown) => string | undefined;
