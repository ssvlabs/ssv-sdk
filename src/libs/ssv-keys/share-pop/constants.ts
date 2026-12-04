/**
 * Wire constants of the share proof of possession (PoP), pinned to the node's
 * `eth/sharepop` package. Private to the SDK.
 */

/** Domain tag of the PoP message: 16 ASCII bytes, no NUL. */
export const SHARE_POP_TAG = 'SSV_SHARE_POP_V1';

export const SIGNATURE_LENGTH = 96;
export const PUBLIC_KEY_LENGTH = 48;
export const ENCRYPTED_KEY_LENGTH = 256;
export const ADDRESS_LENGTH = 20;

/** tag ‖ chainId ‖ contract ‖ owner ‖ nonce ‖ PK ‖ PK_i ‖ o_i ‖ keccak256(Enc_i) */
export const PREIMAGE_LENGTH =
  SHARE_POP_TAG.length +
  8 +
  ADDRESS_LENGTH +
  ADDRESS_LENGTH +
  2 +
  PUBLIC_KEY_LENGTH +
  PUBLIC_KEY_LENGTH +
  8 +
  32;

/** The owner nonce is signed modulo 2^16, in σ and in every proof. */
export const NONCE_MODULUS = 65536n;

export const UINT64_MAX = (1n << 64n) - 1n;

/** Committee sizes 3f + 1 for f = 1..4. */
export const SUPPORTED_OPERATOR_COUNTS: readonly number[] = [4, 7, 10, 13];
