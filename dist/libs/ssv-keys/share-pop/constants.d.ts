/**
 * Wire constants of the share proof of possession (PoP), pinned to the node's
 * `eth/sharepop` package. Private to the SDK.
 */
/** Domain tag of the PoP message: 16 ASCII bytes, no NUL. */
export declare const SHARE_POP_TAG = "SSV_SHARE_POP_V1";
export declare const SIGNATURE_LENGTH = 96;
export declare const PUBLIC_KEY_LENGTH = 48;
export declare const ENCRYPTED_KEY_LENGTH = 256;
export declare const ADDRESS_LENGTH = 20;
/** tag ‖ chainId ‖ contract ‖ owner ‖ nonce ‖ PK ‖ PK_i ‖ o_i ‖ keccak256(Enc_i) */
export declare const PREIMAGE_LENGTH: number;
/** The owner nonce is signed modulo 2^16, in σ and in every proof. */
export declare const NONCE_MODULUS = 65536n;
export declare const UINT64_MAX: bigint;
/** Committee sizes 3f + 1 for f = 1..4. */
export declare const SUPPORTED_OPERATOR_COUNTS: readonly number[];
