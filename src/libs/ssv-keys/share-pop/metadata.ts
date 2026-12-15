import { getAddress, isAddress } from 'viem';

import { SSVKeysException } from '../exceptions/base';
import { decodeSharesHex } from './codec';
import { PUBLIC_KEY_LENGTH } from './constants';
import { toOperatorId } from './context';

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

export const SHARE_REGISTRATION_FIELDS = Object.freeze([
  'ownerAddress',
  'ownerNonce',
  'chainId',
  'contractAddress',
] as const);

/** A metadata envelope is present but invalid or incomplete. */
export class ShareMetadataError extends SSVKeysException {}

const fail = (detail: string) =>
  new ShareMetadataError(`Invalid share registration metadata: ${detail}`);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasOwn = (value: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(value, key);

/**
 * Presence, not value, decides whether an envelope field was supplied: an own
 * field is present whatever its value (including `undefined`); a field that
 * is only inherited is neither absent nor readable and fails closed.
 */
const isPresent = (value: object, key: string): boolean => {
  if (hasOwn(value, key)) return true;
  if (key in value) throw fail(`${key} is inherited, not an own field`);
  return false;
};

const address = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || !isAddress(value)) {
    throw fail(`${field} is not a valid address`);
  }
  return getAddress(value);
};

const safeInteger = (value: unknown, field: string, min: number): number => {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < min
  ) {
    throw fail(`${field} must be a safe integer of at least ${min}`);
  }
  return value;
};

/** Checks a present envelope; never fills a missing field. */
export const normalizeShareMetadata = (
  value: unknown,
): ShareRegistrationMetadata => {
  if (!isRecord(value)) throw fail('not an object');
  return {
    ownerAddress: address(value.ownerAddress, 'ownerAddress'),
    ownerNonce: safeInteger(value.ownerNonce, 'ownerNonce', 0),
    chainId: safeInteger(value.chainId, 'chainId', 1),
    contractAddress: address(value.contractAddress, 'contractAddress'),
  };
};

/**
 * Payload form: a payload without an own `registration` field is bare
 * (`undefined`); an own `registration` with any value, `undefined` included,
 * must be a complete, valid envelope.
 */
export const readPayloadMetadata = (
  payload: unknown,
): ShareRegistrationMetadata | undefined => {
  if (!isRecord(payload)) throw fail('payload is not an object');
  if (!isPresent(payload, 'registration')) return undefined;
  return normalizeShareMetadata(payload.registration);
};

/**
 * Item form: the envelope opens when `data` has an own `chainId` or
 * `contractAddress` field, whatever its value; all four values are then
 * required. `KeySharesData` declares both without an initializer, so SDK
 * items without them (legacy files) carry no such field and stay bare.
 * Layout-agnostic: callers decide what an item without the envelope means for
 * its layout.
 */
export const readItemMetadata = (
  item: unknown,
): ShareRegistrationMetadata | undefined => {
  const data = isRecord(item) ? item.data : undefined;
  if (!isRecord(data)) throw fail('item data is not an object');
  // Both are checked, so an inherited field fails even beside an own one.
  const chainId = isPresent(data, 'chainId');
  const contractAddress = isPresent(data, 'contractAddress');
  if (!chainId && !contractAddress) return undefined;
  return normalizeShareMetadata({
    ownerAddress: data.ownerAddress,
    ownerNonce: data.ownerNonce,
    chainId: data.chainId,
    contractAddress: data.contractAddress,
  });
};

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

const validatorPublicKeyOf = (value: unknown): string => {
  if (
    typeof value !== 'string' ||
    !new RegExp(`^0x[0-9a-fA-F]{${PUBLIC_KEY_LENGTH * 2}}$`).test(value)
  ) {
    throw fail('publicKey is not a 48-byte 0x hex string');
  }
  return value.toLowerCase();
};

const snapshotOf = (
  metadata: ShareRegistrationMetadata,
  payload: unknown,
): SharePoPSnapshot => {
  if (!isRecord(payload)) throw fail('payload is not an object');
  if (!Array.isArray(payload.operatorIds)) {
    throw fail('operatorIds is not an array');
  }
  const operatorIds = payload.operatorIds.map((id) =>
    toOperatorId(id as number | bigint),
  );
  let sharesData: Uint8Array;
  try {
    sharesData = decodeSharesHex(payload.sharesData as string);
  } catch {
    throw fail('sharesData is not 0x-prefixed hex bytes');
  }
  return {
    metadata: { ...metadata },
    sharesData,
    context: {
      chainId: BigInt(metadata.chainId),
      contractAddress: metadata.contractAddress,
      ownerAddress: metadata.ownerAddress,
      ownerNonce: BigInt(metadata.ownerNonce),
      validatorPublicKey: validatorPublicKeyOf(payload.publicKey),
      operatorIds,
    },
  };
};

/** `undefined` for a bare payload; throws on an invalid envelope or payload. */
export const snapshotPayload = (
  payload: unknown,
): SharePoPSnapshot | undefined => {
  const metadata = readPayloadMetadata(payload);
  return metadata && snapshotOf(metadata, payload);
};

/**
 * `undefined` for an item without the envelope; throws on an invalid
 * envelope, or when `data.publicKey` / `data.operators` disagree with the
 * payload.
 */
export const snapshotItem = (item: unknown): SharePoPSnapshot | undefined => {
  const metadata = readItemMetadata(item);
  if (!metadata) return undefined;
  const { data, payload } = item as Record<string, Record<string, unknown>>;
  const snapshot = snapshotOf(metadata, payload);
  if (
    data.publicKey !== undefined &&
    data.publicKey !== null &&
    String(data.publicKey).toLowerCase() !== snapshot.context.validatorPublicKey
  ) {
    throw fail('data.publicKey differs from payload.publicKey');
  }
  if (Array.isArray(data.operators)) {
    const ids = data.operators.map((o) =>
      toOperatorId((o as { id: number | bigint }).id),
    );
    if (
      ids.length !== snapshot.context.operatorIds.length ||
      ids.some((id, i) => id !== snapshot.context.operatorIds[i])
    ) {
      throw fail('data.operators differ from payload.operatorIds');
    }
  }
  return snapshot;
};
