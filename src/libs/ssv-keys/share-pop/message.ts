import { getAddress, keccak256 } from 'viem';

import {
  ADDRESS_LENGTH,
  ENCRYPTED_KEY_LENGTH,
  PREIMAGE_LENGTH,
  PUBLIC_KEY_LENGTH,
  SHARE_POP_TAG,
  UINT64_MAX,
} from './constants';
import { wrapOwnerNonce, type SharePoPRegistration } from './context';
import { SSVKeysException } from '../exceptions/base';

const TAG_BYTES = new TextEncoder().encode(SHARE_POP_TAG);

/**
 * Preimage of m_i (node `sharepop.Preimage`): tag ‖ chainId ‖ contract ‖ owner
 * ‖ nonce ‖ PK ‖ PK_i ‖ o_i ‖ keccak256(Enc_i), integers big-endian, no length
 * prefixes. `Enc_i` is the 256 ciphertext bytes at that operator's slot.
 */
export const buildSharePoPPreimage = (
  registration: SharePoPRegistration,
  sharePublicKey: Uint8Array,
  operatorId: bigint,
  encryptedKey: Uint8Array,
): Uint8Array => {
  const { chainId, contract, owner, nonce, validatorPublicKey } = registration;
  if (
    typeof chainId !== 'bigint' ||
    chainId < 0n ||
    chainId > UINT64_MAX ||
    typeof operatorId !== 'bigint' ||
    operatorId < 0n ||
    operatorId > UINT64_MAX ||
    !Number.isInteger(nonce) ||
    nonce < 0 ||
    nonce > 0xffff ||
    contract.length !== ADDRESS_LENGTH ||
    owner.length !== ADDRESS_LENGTH ||
    validatorPublicKey.length !== PUBLIC_KEY_LENGTH ||
    sharePublicKey.length !== PUBLIC_KEY_LENGTH ||
    encryptedKey.length !== ENCRYPTED_KEY_LENGTH
  ) {
    throw new SSVKeysException(
      'Invalid share proof of possession message fields',
    );
  }
  const out = new Uint8Array(PREIMAGE_LENGTH);
  const view = new DataView(out.buffer);
  let offset = 0;
  const put = (bytes: Uint8Array) => {
    out.set(bytes, offset);
    offset += bytes.length;
  };
  put(TAG_BYTES);
  view.setBigUint64(offset, chainId, false);
  offset += 8;
  put(contract);
  put(owner);
  view.setUint16(offset, nonce, false);
  offset += 2;
  put(validatorPublicKey);
  put(sharePublicKey);
  view.setBigUint64(offset, operatorId, false);
  offset += 8;
  put(keccak256(encryptedKey, 'bytes'));
  return out;
};

/** m_i = keccak256(preimage), the 32-byte digest share key i signs. */
export const sharePoPMessage = (
  registration: SharePoPRegistration,
  sharePublicKey: Uint8Array,
  operatorId: bigint,
  encryptedKey: Uint8Array,
): Uint8Array =>
  keccak256(
    buildSharePoPPreimage(
      registration,
      sharePublicKey,
      operatorId,
      encryptedKey,
    ),
    'bytes',
  );

/**
 * Data signed by σ in both layouts: `${EIP-55 owner}:${nonce mod 65,536}`
 * (node `verifySignature` formats its 16-bit nonce). Unchanged below 65,536.
 */
export const registrationSignatureData = (
  ownerAddress: string,
  ownerNonce: number | bigint,
): string => `${getAddress(ownerAddress)}:${wrapOwnerNonce(ownerNonce)}`;
