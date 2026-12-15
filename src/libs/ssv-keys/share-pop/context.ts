import { getAddress, hexToBytes, isAddress } from 'viem';

import {
  NONCE_MODULUS,
  SUPPORTED_OPERATOR_COUNTS,
  UINT64_MAX,
} from './constants';
import { SharePoPVerificationError } from './errors';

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

const contextError = (detail: string) =>
  new SharePoPVerificationError('context', detail);

/**
 * Exact unsigned 64-bit conversion. JS numbers must be safe integers so that a
 * value is never rounded; bigints are taken as they are.
 */
export const toUint64 = (
  value: unknown,
  what: string,
  min: bigint = 0n,
): bigint => {
  let result: bigint;
  if (typeof value === 'bigint') {
    result = value;
  } else if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw contextError(
        `${what} must be a safe integer or a bigint, got ${value}`,
      );
    }
    result = BigInt(value);
  } else {
    throw contextError(`${what} must be a number or a bigint`);
  }
  if (result < min || result > UINT64_MAX) {
    throw contextError(`${what} ${result} is outside ${min}..${UINT64_MAX}`);
  }
  return result;
};

export const toOperatorId = (value: number | bigint): bigint =>
  toUint64(value, 'operator ID', 1n);

/** The owner nonce as signed in σ and in every proof: nonce mod 65,536. */
export const wrapOwnerNonce = (ownerNonce: number | bigint): number =>
  Number(toUint64(ownerNonce, 'owner nonce') % NONCE_MODULUS);

const toAddress = (value: unknown, what: string) => {
  if (typeof value !== 'string' || !isAddress(value, { strict: false })) {
    throw contextError(`${what} is not a valid address`);
  }
  const checksummed = getAddress(value);
  return { checksummed, bytes: hexToBytes(checksummed) };
};

const toValidatorPublicKey = (value: unknown): Uint8Array => {
  // Owned copy: a Buffer's slice() would still share the caller's storage.
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (typeof value === 'string' && /^0x(?:[0-9a-fA-F]{2})*$/.test(value)) {
    return hexToBytes(value as `0x${string}`);
  }
  throw contextError('validator public key is not 0x-prefixed hex bytes');
};

export const normalizeRegistration = (
  input: Omit<SharePoPContextInput, 'operatorIds'>,
): SharePoPRegistration => {
  if (input === null || typeof input !== 'object') {
    throw contextError('registration context is missing');
  }
  const chainId = toUint64(input.chainId, 'chain ID', 1n);
  const contract = toAddress(input.contractAddress, 'contract address');
  const owner = toAddress(input.ownerAddress, 'owner address');
  const ownerNonce = toUint64(input.ownerNonce, 'owner nonce');
  return {
    chainId,
    contract: contract.bytes,
    contractAddress: contract.checksummed,
    owner: owner.bytes,
    ownerAddress: owner.checksummed,
    ownerNonce,
    nonce: Number(ownerNonce % NONCE_MODULUS),
    validatorPublicKey: toValidatorPublicKey(input.validatorPublicKey),
  };
};

/** Positive uint64 IDs, a supported committee size, no duplicates (node `validateOperators`). */
export const normalizeOperatorIds = (
  operatorIds: ReadonlyArray<number | bigint>,
): bigint[] => {
  if (!Array.isArray(operatorIds)) {
    throw contextError('operator IDs are missing');
  }
  const ids = operatorIds.map((id) => toOperatorId(id));
  if (!SUPPORTED_OPERATOR_COUNTS.includes(ids.length)) {
    throw contextError(
      `operator count ${ids.length} is not one of ${SUPPORTED_OPERATOR_COUNTS.join(', ')}`,
    );
  }
  if (new Set(ids).size !== ids.length) {
    throw contextError('operator IDs contain a duplicate');
  }
  return ids;
};
