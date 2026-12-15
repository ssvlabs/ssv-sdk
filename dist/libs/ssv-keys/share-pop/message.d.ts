import { SharePoPRegistration } from './context';
/**
 * Preimage of m_i (node `sharepop.Preimage`): tag ‖ chainId ‖ contract ‖ owner
 * ‖ nonce ‖ PK ‖ PK_i ‖ o_i ‖ keccak256(Enc_i), integers big-endian, no length
 * prefixes. `Enc_i` is the 256 ciphertext bytes at that operator's slot.
 */
export declare const buildSharePoPPreimage: (registration: SharePoPRegistration, sharePublicKey: Uint8Array, operatorId: bigint, encryptedKey: Uint8Array) => Uint8Array;
/** m_i = keccak256(preimage), the 32-byte digest share key i signs. */
export declare const sharePoPMessage: (registration: SharePoPRegistration, sharePublicKey: Uint8Array, operatorId: bigint, encryptedKey: Uint8Array) => Uint8Array;
/**
 * Data signed by σ in both layouts: `${EIP-55 owner}:${nonce mod 65,536}`
 * (node `verifySignature` formats its 16-bit nonce). Unchanged below 65,536.
 */
export declare const registrationSignatureData: (ownerAddress: string, ownerNonce: number | bigint) => string;
