import { hexToBytes } from 'viem';

import { SSVKeysException } from '../exceptions/base';
import {
  ENCRYPTED_KEY_LENGTH,
  PUBLIC_KEY_LENGTH,
  SIGNATURE_LENGTH,
} from './constants';
import { SharesLayoutError } from './errors';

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

const assertOperatorCount = (operatorCount: number): void => {
  if (!Number.isSafeInteger(operatorCount) || operatorCount <= 0) {
    throw new SSVKeysException('Invalid operator count');
  }
};

export const legacySharesLength = (operatorCount: number): number => {
  assertOperatorCount(operatorCount);
  return (
    SIGNATURE_LENGTH +
    (PUBLIC_KEY_LENGTH + ENCRYPTED_KEY_LENGTH) * operatorCount
  );
};

export const popSharesLength = (operatorCount: number): number =>
  legacySharesLength(operatorCount) + SIGNATURE_LENGTH * operatorCount;

/** Strict `0x`-prefixed, even-length hex to bytes. */
export const decodeSharesHex = (value: string): Uint8Array => {
  if (typeof value !== 'string' || !/^0x(?:[0-9a-fA-F]{2})*$/.test(value)) {
    throw new SSVKeysException('Invalid byte string format');
  }
  return hexToBytes(value as `0x${string}`);
};

const split = (buf: Uint8Array, width: number, count: number): Uint8Array[] =>
  Array.from({ length: count }, (_, i) =>
    buf.slice(i * width, (i + 1) * width),
  );

/**
 * An owned copy of caller bytes. `Buffer#slice` and `subarray` return views
 * over the caller's storage; constructing a plain Uint8Array copies.
 */
export const ownedBytes = (bytes: Uint8Array): Uint8Array =>
  new Uint8Array(bytes);

export const parseSharesData = (
  input: Uint8Array,
  operatorCount: number,
): ParsedSharesData => {
  assertOperatorCount(operatorCount);
  const bytes = ownedBytes(input);
  let layout: SharesLayout;
  if (bytes.length === legacySharesLength(operatorCount)) {
    layout = 'legacy';
  } else if (bytes.length === popSharesLength(operatorCount)) {
    layout = 'pop';
  } else {
    throw new SharesLayoutError(operatorCount, bytes.length);
  }

  const pubKeysOffset = SIGNATURE_LENGTH;
  const encOffset = pubKeysOffset + PUBLIC_KEY_LENGTH * operatorCount;
  const proofsOffset = encOffset + ENCRYPTED_KEY_LENGTH * operatorCount;

  return {
    layout,
    signature: bytes.slice(0, SIGNATURE_LENGTH),
    sharePublicKeys: split(
      bytes.subarray(pubKeysOffset, encOffset),
      PUBLIC_KEY_LENGTH,
      operatorCount,
    ),
    encryptedKeys: split(
      bytes.subarray(encOffset, proofsOffset),
      ENCRYPTED_KEY_LENGTH,
      operatorCount,
    ),
    proofs:
      layout === 'pop'
        ? split(bytes.subarray(proofsOffset), SIGNATURE_LENGTH, operatorCount)
        : [],
  };
};

/** Assemble a layout from its parts, checking every width and count. */
export const encodeSharesData = (parts: {
  signature: Uint8Array;
  sharePublicKeys: readonly Uint8Array[];
  encryptedKeys: readonly Uint8Array[];
  proofs?: readonly Uint8Array[];
}): Uint8Array => {
  const n = parts.sharePublicKeys.length;
  const proofs = parts.proofs ?? [];
  const widthsOk =
    parts.signature.length === SIGNATURE_LENGTH &&
    parts.sharePublicKeys.every((k) => k.length === PUBLIC_KEY_LENGTH) &&
    parts.encryptedKeys.length === n &&
    parts.encryptedKeys.every((k) => k.length === ENCRYPTED_KEY_LENGTH) &&
    (proofs.length === 0 || proofs.length === n) &&
    proofs.every((p) => p.length === SIGNATURE_LENGTH);
  if (n === 0 || !widthsOk) {
    throw new SSVKeysException('Invalid shares parts for the wire layout');
  }
  const all = [
    parts.signature,
    ...parts.sharePublicKeys,
    ...parts.encryptedKeys,
    ...proofs,
  ];
  const out = new Uint8Array(all.reduce((total, p) => total + p.length, 0));
  let offset = 0;
  for (const part of all) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};
