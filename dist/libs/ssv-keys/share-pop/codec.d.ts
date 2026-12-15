/**
 * Fixed-width codec of `sharesData` (node `sharepop.Parse`):
 *   legacy: σ ‖ PK_1..PK_n ‖ Enc_1..Enc_n            (96 + 304n bytes)
 *   PoP:    σ ‖ PK_1..PK_n ‖ Enc_1..Enc_n ‖ π_1..π_n  (96 + 400n bytes)
 * The layout follows from the length alone; no width is ever derived from the
 * remaining length.
 */
export type SharesLayout = 'legacy' | 'pop';
export interface ParsedSharesData {
    layout: SharesLayout;
    signature: Uint8Array;
    sharePublicKeys: Uint8Array[];
    encryptedKeys: Uint8Array[];
    /** Empty for the legacy layout. */
    proofs: Uint8Array[];
}
export declare const legacySharesLength: (operatorCount: number) => number;
export declare const popSharesLength: (operatorCount: number) => number;
/** Strict `0x`-prefixed, even-length hex to bytes. */
export declare const decodeSharesHex: (value: string) => Uint8Array;
/**
 * An owned copy of caller bytes. `Buffer#slice` and `subarray` return views
 * over the caller's storage; constructing a plain Uint8Array copies.
 */
export declare const ownedBytes: (bytes: Uint8Array) => Uint8Array;
export declare const parseSharesData: (input: Uint8Array, operatorCount: number) => ParsedSharesData;
/** Assemble a layout from its parts, checking every width and count. */
export declare const encodeSharesData: (parts: {
    signature: Uint8Array;
    sharePublicKeys: readonly Uint8Array[];
    encryptedKeys: readonly Uint8Array[];
    proofs?: readonly Uint8Array[];
}) => Uint8Array;
