import { bytesToHex } from 'viem';

import { SSVKeysException } from '../exceptions/base';
import { legacySharesLength, popSharesLength } from './codec';
import {
  ShareMetadataError,
  snapshotItem,
  type ShareRegistrationMetadata,
  type SharePoPSnapshot,
} from './metadata';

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
export const POP_FILE_VERSION = 'v2.0.0';
export const LEGACY_FILE_VERSIONS: readonly string[] = ['v1.1.0', 'v1.2.0'];

/** A keyshares file or item cannot be read, written or serialized as PoP. */
export class KeySharesFileError extends SSVKeysException {}

export const LEGACY_WRITE_REFUSAL =
  'the SDK writes only v2.0.0 keyshares files in the PoP layout and no legacy keyshares; use @ssv-labs/ssv-sdk 1.1.1 for legacy keyshares';

export type ItemLayout = 'legacy' | 'pop' | 'unknown';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The layout of a payload from its own fields: the byte length of
 * `sharesData` against the count of `operatorIds`. Never throws.
 */
export const payloadLayout = (payload: unknown): ItemLayout => {
  if (!isRecord(payload)) return 'unknown';
  const { sharesData, operatorIds } = payload;
  if (
    !Array.isArray(operatorIds) ||
    operatorIds.length === 0 ||
    typeof sharesData !== 'string' ||
    !/^0x(?:[0-9a-fA-F]{2})*$/.test(sharesData)
  ) {
    return 'unknown';
  }
  const length = (sharesData.length - 2) / 2;
  if (length === popSharesLength(operatorIds.length)) return 'pop';
  if (length === legacySharesLength(operatorIds.length)) return 'legacy';
  return 'unknown';
};

export const itemLayout = (item: unknown): ItemLayout =>
  payloadLayout(isRecord(item) ? item.payload : undefined);

/** The explicit schema of a `v2.0.0` file item. */
export interface PoPFileItem {
  data: {
    ownerNonce: number;
    ownerAddress: string;
    publicKey: string;
    operators: { id: number; operatorKey: string }[] | null;
    chainId: number;
    contractAddress: string;
  };
  payload: {
    sharesData: string;
    publicKey: string;
    operatorIds: number[];
  };
}

const safeId = (id: bigint): number => {
  if (id > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ShareMetadataError(
      `Invalid share registration metadata: operator ID ${id} is not a safe integer`,
    );
  }
  return Number(id);
};

/**
 * Copies operator entries into the explicit schema; their IDs must equal the
 * payload IDs in order.
 */
export const fileOperators = (
  operators: unknown,
  operatorIds: readonly bigint[],
): PoPFileItem['data']['operators'] => {
  if (operators === null || operators === undefined) return null;
  if (!Array.isArray(operators)) {
    throw new ShareMetadataError(
      'Invalid share registration metadata: data.operators is not an array',
    );
  }
  const copied = operators.map((operator) => {
    if (!isRecord(operator)) {
      throw new ShareMetadataError(
        'Invalid share registration metadata: an operator is not an object',
      );
    }
    return {
      id: Number(operator.id),
      operatorKey: String(operator.operatorKey),
    };
  });
  if (
    copied.length !== operatorIds.length ||
    copied.some(
      (o, i) => !Number.isSafeInteger(o.id) || BigInt(o.id) !== operatorIds[i],
    )
  ) {
    throw new ShareMetadataError(
      'Invalid share registration metadata: data.operators differ from payload.operatorIds',
    );
  }
  return copied;
};

/** The file item of a checked snapshot, with explicit fields only. */
export const fileItemOf = (
  snapshot: SharePoPSnapshot,
  operators: PoPFileItem['data']['operators'],
): PoPFileItem => {
  const { metadata, context } = snapshot;
  const publicKey = context.validatorPublicKey;
  return {
    data: {
      ownerNonce: metadata.ownerNonce,
      ownerAddress: metadata.ownerAddress,
      publicKey,
      operators: operators && operators.map((o) => ({ ...o })),
      chainId: metadata.chainId,
      contractAddress: metadata.contractAddress,
    },
    payload: {
      sharesData: bytesToHex(snapshot.sharesData),
      publicKey,
      operatorIds: context.operatorIds.map(safeId),
    },
  };
};

/** A PoP-layout item without the domain envelope is incomplete claimed metadata. */
const missingEnvelope = () =>
  new ShareMetadataError(
    'Invalid share registration metadata: a PoP-layout item must record ownerAddress, ownerNonce, chainId and contractAddress; none are taken from defaults',
  );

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
export const preparePoPItem = (item: unknown): PreparedPoPItem => {
  const layout = itemLayout(item);
  if (layout !== 'pop') {
    throw new KeySharesFileError(
      layout === 'legacy'
        ? `Keyshares item is in the legacy layout: ${LEGACY_WRITE_REFUSAL}`
        : 'Keyshares item shares data fit neither layout for its operator count',
    );
  }
  const snapshot = snapshotItem(item);
  if (!snapshot) throw missingEnvelope();
  const data = (item as { data: Record<string, unknown> }).data;
  return {
    snapshot,
    fileItem: fileItemOf(
      snapshot,
      fileOperators(data.operators, snapshot.context.operatorIds),
    ),
  };
};

// ---------------------------------------------------------------------------
// Verified-item records for the synchronous serializers
// ---------------------------------------------------------------------------

const verified = new WeakMap<object, string>();

/** Records the file item of a fully verified item. */
export const recordVerifiedItem = (item: object, fileItem: PoPFileItem) => {
  verified.set(item, JSON.stringify(fileItem));
};

/** Records a freshly created item; its fields are the verified ones. */
export const recordCreatedItem = (item: object): void => {
  recordVerifiedItem(item, preparePoPItem(item).fileItem);
};

export const hasVerificationRecord = (item: object): boolean =>
  verified.has(item);

/**
 * The verified file item, when the item's current state still equals the
 * record; throws otherwise. Synchronous.
 */
export const verifiedFileItem = (item: object): PoPFileItem => {
  const recorded = verified.get(item);
  if (recorded === undefined) {
    throw new KeySharesFileError(
      'This PoP keyshares item has no successful verification to serialize from: create it with createShares, read it with KeySharesItem.fromJson or KeyShares.fromJson, or write it with writeKeysharesFile',
    );
  }
  let current: string;
  try {
    current = JSON.stringify(preparePoPItem(item).fileItem);
  } catch {
    current = '';
  }
  if (current !== recorded) {
    throw new KeySharesFileError(
      'This PoP keyshares item changed after its verification; read it again to verify the new contents',
    );
  }
  return JSON.parse(recorded) as PoPFileItem;
};

// ---------------------------------------------------------------------------
// Owned structured input
// ---------------------------------------------------------------------------

const copyOwned = (value: unknown, seen: Map<object, unknown>): unknown => {
  if (typeof value !== 'object' || value === null) return value;
  if (seen.has(value)) return seen.get(value);
  let out: unknown;
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(value)) {
    out = Buffer.from(value);
  } else if (value instanceof DataView) {
    out = new DataView(
      value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength),
    );
  } else if (ArrayBuffer.isView(value)) {
    out = (value as unknown as { slice: () => unknown }).slice();
  } else if (value instanceof ArrayBuffer) {
    out = value.slice(0);
  } else if (value instanceof Date) {
    out = new Date(value.getTime());
  } else if (value instanceof RegExp) {
    out = new RegExp(value.source, value.flags);
  } else if (
    value instanceof Promise ||
    value instanceof WeakMap ||
    value instanceof WeakSet
  ) {
    out = value;
  } else if (value instanceof Map) {
    const map = new Map<unknown, unknown>();
    seen.set(value, map);
    for (const [key, entry] of value) {
      map.set(copyOwned(key, seen), copyOwned(entry, seen));
    }
    return map;
  } else if (value instanceof Set) {
    const set = new Set<unknown>();
    seen.set(value, set);
    for (const entry of value) set.add(copyOwned(entry, seen));
    return set;
  } else if (Array.isArray(value)) {
    const array: unknown[] = new Array(value.length);
    seen.set(value, array);
    for (let i = 0; i < value.length; i += 1) {
      array[i] = copyOwned(value[i], seen);
    }
    return array;
  } else {
    const object = Object.create(Object.getPrototypeOf(value)) as object;
    seen.set(value, object);
    for (const key of Object.getOwnPropertyNames(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
      const field =
        'value' in descriptor
          ? descriptor.value
          : (value as Record<string, unknown>)[key];
      Object.defineProperty(object, key, {
        value: copyOwned(field, seen),
        enumerable: descriptor.enumerable,
        writable: 'value' in descriptor ? descriptor.writable : true,
        configurable: true,
      });
    }
    const record = verified.get(value);
    if (record !== undefined) verified.set(object, record);
    return object;
  }
  seen.set(value, out);
  return out;
};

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
export const ownedInput = <T>(value: T): T => copyOwned(value, new Map()) as T;

/** True when a writer-supplied owner or nonce differs from recorded metadata. */
export const writerContextProblem = (
  metadata: ShareRegistrationMetadata,
  index: number,
  ownerAddress: unknown,
  nonce: unknown,
): string | undefined => {
  if (
    ownerAddress !== undefined &&
    (typeof ownerAddress !== 'string' ||
      ownerAddress.toLowerCase() !== metadata.ownerAddress.toLowerCase())
  ) {
    return `the supplied ownerAddress differs from the owner recorded for keyshares item ${index}`;
  }
  if (
    nonce !== undefined &&
    (typeof nonce !== 'number' || nonce + index !== metadata.ownerNonce)
  ) {
    return `the supplied nonce (${String(nonce)} + ${index}) differs from the owner nonce ${metadata.ownerNonce} recorded for keyshares item ${index}`;
  }
  return undefined;
};
