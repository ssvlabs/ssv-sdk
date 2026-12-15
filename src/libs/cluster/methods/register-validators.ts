import type { ClusterSize } from '@/config';
import { registerValidatorsByClusterSizeLimits } from '@/config';
import type { ConfigReturnType } from '@/config/create';
import type { SmartFnWriteOptions } from '@/contract-interactions/types';
import type { IKeySharesPartialPayload } from '@/libs/ssv-keys/interfaces';
import type { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import type { KeySharesPayload } from '@/libs/ssv-keys/KeyShares/KeySharesData/KeySharesPayload';
import { SSVKeys, validateRegisteredShares } from '@/libs/ssv-keys/SSVKeys';
import {
  itemLayout,
  ownedInput,
  payloadLayout,
} from '@/libs/ssv-keys/share-pop/file';
import {
  ShareMetadataError,
  snapshotItem,
  snapshotPayload,
  type SharePoPSnapshot,
} from '@/libs/ssv-keys/share-pop/metadata';
import {
  resolveShareNetworkByInstance,
  type ShareNetwork,
} from '@/libs/ssv-keys/share-pop/networks';
import { verifySharePoP } from '@/libs/ssv-keys/share-pop/verify';
import {
  canonicalOwnerLogs,
  fetchOwnerBlockLogs,
  instanceDomain,
  isPoPEventShares,
  ownerNonceBeforeBlock,
  receiptHasPoPOwnerLog,
  settle,
  UnverifiableEventError,
  type EvidenceReceipt,
  type ValidatorAddedLog,
} from '@/libs/utils/methods/keyshare-events';
import { isKeySharesItem } from '@/utils';
import {
  createClusterId,
  createEmptyCluster,
  toSolidityCluster,
} from '@/utils/cluster';
import { isUndefined } from 'lodash-es';

import type { Address, Hex } from 'viem';
import { bytesToHex, getAddress, isAddress } from 'viem';

type RegisterValidatorsProps = SmartFnWriteOptions<{
  keyshares: KeySharesItem[] | KeySharesPayload[] | IKeySharesPartialPayload[];
  depositAmount?: bigint;
  ownerAddress?: Address;
}>;

// ---------------------------------------------------------------------------
// Registration preflight: one check for both routes
// ---------------------------------------------------------------------------

/** The checked batch both routes encode, owned by the call and frozen. */
interface OutboundBatch {
  readonly ownerAddress: string;
  /** Payload order, as given (numbers, or bigints within uint64). */
  readonly operatorIds: readonly (number | bigint)[];
  readonly publicKeys: readonly Hex[];
  readonly sharesData: readonly Hex[];
}

const UINT64_MAX = (1n << 64n) - 1n;
const PUBLIC_KEY_HEX = /^0x[0-9a-fA-F]{96}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isSet = (value: unknown) => value !== null && value !== undefined;

const entryError = (index: number, detail: string) =>
  new Error(`Keyshares entry ${index} ${detail}`);

/** A positive operator ID without rounding: a safe integer or a uint64 bigint. */
const isOperatorId = (id: unknown): id is number | bigint =>
  (typeof id === 'number' && Number.isSafeInteger(id) && id >= 1) ||
  (typeof id === 'bigint' && id >= 1n && id <= UINT64_MAX);

const sameOwner = (recorded: string, effective: string): boolean =>
  isAddress(recorded, { strict: false }) &&
  isAddress(effective, { strict: false }) &&
  getAddress(recorded) === getAddress(effective);

const metadataError = (index: number, detail: string) =>
  new ShareMetadataError(
    `Invalid share registration metadata: keyshares entry ${index} ${detail}`,
  );

const sameMetadata = (
  a: SharePoPSnapshot['metadata'],
  b: SharePoPSnapshot['metadata'],
): boolean =>
  a.ownerAddress === b.ownerAddress &&
  a.ownerNonce === b.ownerNonce &&
  a.chainId === b.chainId &&
  a.contractAddress === b.contractAddress;

/**
 * An item checked through a claim on its payload must not contradict it in
 * `data`: a set `data.publicKey` and `data.operators` agree with the payload,
 * as `snapshotItem` requires of a `data` envelope.
 */
const assertDataAgrees = (
  data: Record<string, unknown>,
  snapshot: SharePoPSnapshot,
  index: number,
) => {
  if (
    isSet(data.publicKey) &&
    String(data.publicKey).toLowerCase() !== snapshot.context.validatorPublicKey
  ) {
    throw metadataError(index, 'data.publicKey differs from payload.publicKey');
  }
  if (Array.isArray(data.operators)) {
    const ids = data.operators.map((o: unknown) =>
      isRecord(o) ? o.id : undefined,
    );
    const expected = snapshot.context.operatorIds;
    if (
      ids.length !== expected.length ||
      ids.some((id, i) => !isOperatorId(id) || BigInt(id) !== expected[i])
    ) {
      throw metadataError(
        index,
        'data.operators differ from payload.operatorIds',
      );
    }
  }
};

/**
 * The registration metadata of a PoP entry, or `undefined` for a genuinely
 * bare one (an entry is bare only when it claims metadata nowhere).
 * - A payload is metadata-bearing when it has an own `registration` field.
 * - An item is metadata-bearing when its data has the domain envelope, when
 *   its data records an owner or nonce (then the complete envelope is
 *   required), or when its payload has an own `registration` field, whatever
 *   its value, `undefined` included. With both a data envelope and a payload
 *   claim, the two must be identical.
 * An item with none of them is a bare payload in an item (what
 * pre-registration returns for one). Any invalid or incomplete claim throws.
 */
const metadataOf = (
  entry: unknown,
  isItem: boolean,
  index: number,
): SharePoPSnapshot | undefined => {
  if (!isItem) return snapshotPayload(entry);
  const { data, payload } = entry as {
    data: Record<string, unknown>;
    payload: unknown;
  };
  const fromData = snapshotItem(entry);
  if (!fromData && (isSet(data.ownerAddress) || isSet(data.ownerNonce))) {
    throw metadataError(
      index,
      'records an owner or nonce but no chainId and contractAddress; a PoP-layout item must record all four',
    );
  }
  // Own `registration` on the item's payload, any value: a metadata claim.
  const fromPayload = snapshotPayload(payload);
  if (!fromPayload) return fromData;
  if (fromData) {
    if (!sameMetadata(fromData.metadata, fromPayload.metadata)) {
      throw metadataError(
        index,
        'payload.registration differs from the owner, nonce, chainId and contractAddress recorded in data',
      );
    }
    return fromData;
  }
  assertDataAgrees(data, fromPayload, index);
  return fromPayload;
};

/**
 * Checks a registration batch and returns the exact batch to encode.
 * Everything up to the returned promise's first await runs synchronously on
 * an owned copy of `keyshares`, so later caller mutation reaches neither the
 * checks nor the calldata. Every entry is checked (structure, layout,
 * metadata, domain, owner and full PoP verification of metadata-bearing
 * entries) before the caller performs any lookup, encoding or send.
 */
const preflightRegistration = (
  config: ConfigReturnType,
  input: unknown,
  ownerAddress: string,
): Promise<OutboundBatch> => {
  const keyshares = ownedInput(input);

  // The instance selects one entry of the share network table; mainnet and
  // pairs outside the table are refused in this release.
  const network: ShareNetwork = resolveShareNetworkByInstance(
    config?.chain?.id,
    config?.contractAddresses?.setter,
  );

  if (!Array.isArray(keyshares) || keyshares.length === 0) {
    throw new Error(
      'No keyshares to register: pass at least one keyshares item or payload',
    );
  }

  const entries = keyshares.map((entry: unknown) => {
    const isItem = isKeySharesItem(entry);
    return {
      entry,
      isItem,
      payload: (isItem ? (entry as { payload: unknown }).payload : entry) as
        | Record<string, unknown>
        | undefined,
    };
  });

  const first = entries[0].payload;
  const firstIds = isRecord(first) ? first.operatorIds : undefined;
  const clusterSize = (
    Array.isArray(firstIds) ? firstIds.length : 0
  ) as ClusterSize;
  const limit = registerValidatorsByClusterSizeLimits[clusterSize];
  if (!limit) {
    throw new Error(
      `Invalid number of operators in keyshares: ${clusterSize}, should be one of: ${Object.keys(registerValidatorsByClusterSizeLimits).join(', ')}`,
    );
  }
  if (entries.length > limit) {
    throw new Error(
      `You can't register more than ${limit} validators in a single transaction`,
    );
  }

  // Layout of every entry first, so a legacy entry anywhere names 1.1.1, the
  // SDK release that still registers legacy shares.
  entries.forEach(({ entry, isItem, payload }, index) => {
    const layout = isItem ? itemLayout(entry) : payloadLayout(payload);
    if (layout === 'legacy') {
      throw entryError(
        index,
        'is in the legacy layout: legacy keyshares cannot be registered with this SDK version; use @ssv-labs/ssv-sdk 1.1.1 to register them',
      );
    }
    if (layout !== 'pop') {
      throw entryError(
        index,
        'shares data fit neither the legacy nor the PoP layout for its operator count',
      );
    }
  });

  // Structure: every entry has a 48-byte key and the same strictly
  // ascending operator IDs as the first.
  const operatorIds = firstIds as unknown[];
  entries.forEach(({ payload }, index) => {
    const p = payload as Record<string, unknown>;
    if (typeof p.publicKey !== 'string' || !PUBLIC_KEY_HEX.test(p.publicKey)) {
      throw entryError(index, 'publicKey is not a 48-byte 0x hex string');
    }
    const ids = p.operatorIds as unknown[];
    if (!ids.every(isOperatorId)) {
      throw entryError(
        index,
        'has an invalid operator ID: operator IDs must be positive safe integers or uint64 bigints',
      );
    }
    if (ids.some((id, i) => i > 0 && BigInt(id) <= BigInt(ids[i - 1]))) {
      throw entryError(index, 'operator IDs must be strictly ascending');
    }
    if (
      ids.length !== operatorIds.length ||
      ids.some((id, i) => BigInt(id) !== BigInt(operatorIds[i] as number))
    ) {
      throw entryError(index, 'operator IDs differ from keyshares entry 0');
    }
  });

  // Metadata-bearing entries: recorded domain and owner bound to this
  // instance and the effective registering owner (EIP-55 on both sides).
  const checked = entries.map(({ entry, isItem, payload }, index) => {
    const snapshot = metadataOf(entry, isItem, index);
    if (snapshot) {
      const { metadata } = snapshot;
      if (
        metadata.chainId !== network.chainId ||
        getAddress(metadata.contractAddress) !==
          getAddress(network.contractAddress)
      ) {
        throw entryError(
          index,
          `was signed for chain ${metadata.chainId} and contract ${getAddress(metadata.contractAddress)}, but this instance registers on chain ${network.chainId} with contract ${network.contractAddress}`,
        );
      }
      if (!sameOwner(metadata.ownerAddress, ownerAddress)) {
        throw entryError(
          index,
          `was signed for owner ${getAddress(metadata.ownerAddress)}, not the registering owner ${String(ownerAddress)}`,
        );
      }
    }
    const p = payload as Record<string, string>;
    return {
      snapshot,
      publicKey: (snapshot
        ? snapshot.context.validatorPublicKey
        : p.publicKey) as Hex,
      sharesData: (snapshot
        ? bytesToHex(snapshot.sharesData)
        : p.sharesData) as Hex,
    };
  });

  const outbound: OutboundBatch = Object.freeze({
    ownerAddress,
    operatorIds: Object.freeze([...(operatorIds as (number | bigint)[])]),
    publicKeys: Object.freeze(checked.map((c) => c.publicKey)),
    sharesData: Object.freeze(checked.map((c) => c.sharesData)),
  });

  // Full ordered verification of every metadata-bearing entry, on the owned
  // snapshot, before anything leaves the call. Bare entries are not checked
  // cryptographically; they get the structural checks above only.
  return (async () => {
    for (const { snapshot } of checked) {
      if (snapshot) await verifySharePoP(snapshot.sharesData, snapshot.context);
    }
    return outbound;
  })();
};

const lookupCluster = async (
  config: ConfigReturnType,
  batch: OutboundBatch,
) => {
  const clusterId = createClusterId(
    batch.ownerAddress,
    batch.operatorIds as number[],
  );
  const { cluster } = await config.api.getCluster({
    id: clusterId,
  });
  return cluster ? toSolidityCluster(cluster) : createEmptyCluster();
};

export const registerValidators = async (
  config: ConfigReturnType,
  {
    args: { keyshares, depositAmount = 0n },
    ...writeOptions
  }: RegisterValidatorsProps,
) => {
  // The wallet caller is the registering owner of a send.
  const ownerAddress = config.walletClient?.account?.address;

  if (!ownerAddress) {
    throw new Error(
      'walletClient with account is required for write operations',
    );
  }

  const batch = await preflightRegistration(config, keyshares, ownerAddress);
  const snapshot = await lookupCluster(config, batch);
  const operatorIds = batch.operatorIds.map(BigInt);

  if (batch.publicKeys.length === 1) {
    return config.contract.ssv.write.registerValidator({
      value: depositAmount,
      args: {
        cluster: snapshot,
        operatorIds,
        publicKey: batch.publicKeys[0],
        sharesData: batch.sharesData[0],
      },
      ...writeOptions,
    });
  }

  return config.contract.ssv.write.bulkRegisterValidator({
    value: depositAmount,
    args: {
      cluster: snapshot,
      operatorIds,
      publicKeys: [...batch.publicKeys],
      sharesData: [...batch.sharesData],
    },
    ...writeOptions,
  });
};
export const registerValidatorsRawData = async (
  config: ConfigReturnType,
  { args: { keyshares, ownerAddress } }: RegisterValidatorsProps,
) => {
  const resolvedOwnerAddress =
    ownerAddress ?? config.walletClient?.account?.address;

  if (!resolvedOwnerAddress) {
    throw new Error(
      'ownerAddress is required when walletClient.account.address is not available',
    );
  }

  const batch = await preflightRegistration(
    config,
    keyshares,
    resolvedOwnerAddress,
  );
  const snapshot = await lookupCluster(config, batch);
  const operatorIds = batch.operatorIds.map(BigInt);

  if (batch.publicKeys.length === 1) {
    return config.contract.ssv.write.registerValidator.getTransactionData({
      cluster: snapshot,
      operatorIds,
      publicKey: batch.publicKeys[0],
      sharesData: batch.sharesData[0],
    });
  }

  return config.contract.ssv.write.bulkRegisterValidator.getTransactionData({
    cluster: snapshot,
    operatorIds,
    publicKeys: [...batch.publicKeys],
    sharesData: [...batch.sharesData],
  });
};

const ssvKeys = new SSVKeys();

/**
 * Validates the registering owner's ValidatorAdded events in the block of a
 * transaction receipt (explicit owner, then the wallet). Blocks with only
 * legacy layout events keep the existing checks and result. When the
 * owner's events or receipt logs include the PoP layout, every event of the
 * report is checked in log-index order with the owner nonce proven from the
 * block's logs and the subgraph, PoP events fully against the instance's
 * chain ID and SSV contract; the result adds `status`. Missing or
 * inconsistent evidence returns `status: 'unverifiable'` with a `reason`,
 * no validations and no nonce.
 */
export const validateSharesPostRegistration = async (
  config: ConfigReturnType,
  args: {
    txHash: Hex;
    ownerAddress?: Address;
  },
) => {
  const ownerAddress =
    args.ownerAddress ?? config.walletClient?.account?.address;

  if (!ownerAddress) {
    throw new Error(
      'ownerAddress is required when walletClient.account.address is not available',
    );
  }

  const receipt = await config.publicClient.waitForTransactionReceipt({
    hash: args.txHash,
  });

  const historical = await settle(
    config.api.getOwnerNonce({
      owner: ownerAddress,
      block: Number(receipt.blockNumber) - 1,
    }),
  );
  // The existing nonce rule, checked first on the legacy path.
  const legacyOwnerNonce = () => {
    if (!historical.ok) throw historical.error;
    const ownerNonce = historical.value?.nonce;
    if (isUndefined(ownerNonce)) {
      throw new Error('Could not fetch owner nonce');
    }
    return ownerNonce;
  };

  const setter = config.contractAddresses?.setter;
  const receiptPoP =
    typeof setter === 'string' &&
    receiptHasPoPOwnerLog(
      receipt as unknown as EvidenceReceipt,
      ownerAddress,
      setter,
    );
  const unverifiableReport = (reason: string) => ({
    isValid: false as const,
    status: 'unverifiable' as const,
    reason,
    validations: [] as never[],
    invalids: [] as never[],
    ownerNonceAtBlock: undefined,
    block: Number(receipt.blockNumber),
  });

  let validatorAddedEvents: Awaited<ReturnType<typeof fetchOwnerBlockLogs>>;
  try {
    validatorAddedEvents = await fetchOwnerBlockLogs(
      config,
      ownerAddress,
      receipt.blockNumber,
    );
  } catch (e) {
    if (receiptPoP) return unverifiableReport('the block log request failed');
    legacyOwnerNonce();
    throw e;
  }

  const popBearing =
    receiptPoP ||
    validatorAddedEvents.some((e) =>
      isPoPEventShares(e.args?.shares, e.args?.operatorIds?.length),
    );

  if (!popBearing) {
    const ownerNonce = legacyOwnerNonce();

    if (!validatorAddedEvents.length) {
      throw new Error('No ValidatorAdded events found in the receipt');
    }

    const validations: {
      event: (typeof validatorAddedEvents)[number];
      validation: Awaited<
        ReturnType<typeof ssvKeys.validateSharesPostRegistration>
      >;
    }[] = [];

    for (const [index, e] of validatorAddedEvents.entries()) {
      validations.push({
        event: e,
        validation: await ssvKeys.validateSharesPostRegistration({
          blockNumber: Number(receipt.blockNumber),
          operatorsCount: e.args.operatorIds!.length,
          isAccountExists: false,
          ownerAddress,
          ownerNonce: ownerNonce + index,
          shares: e.args.shares!,
          validatorPublicKey: e.args.publicKey!,
        }),
      });
    }

    const isValid = validations.every((r) => r.validation.isValid);
    const invalids = validations.filter((r) => !r.validation.isValid);

    return {
      isValid,
      validations,
      invalids,
      ownerNonceAtBlock: ownerNonce,
      block: Number(receipt.blockNumber),
    };
  }

  try {
    const domain = instanceDomain(config);
    const events = canonicalOwnerLogs(
      args.txHash,
      receipt as unknown as EvidenceReceipt,
      validatorAddedEvents as unknown as ((typeof validatorAddedEvents)[number] &
        ValidatorAddedLog)[],
      ownerAddress,
      domain.contractAddress,
    );
    if (!events.length) {
      throw new Error('No ValidatorAdded events found in the receipt');
    }
    const priorNonce = await ownerNonceBeforeBlock(
      config,
      ownerAddress,
      receipt.blockNumber,
      historical,
    );

    const validations: {
      event: (typeof validatorAddedEvents)[number];
      validation: Awaited<ReturnType<typeof validateRegisteredShares>>;
    }[] = [];
    for (const [position, e] of events.entries()) {
      const operatorIds = [...e.args.operatorIds!];
      validations.push({
        event: e,
        validation: await validateRegisteredShares(
          {
            blockNumber: Number(receipt.blockNumber),
            operatorsCount: operatorIds.length,
            isAccountExists: false,
            ownerAddress,
            ownerNonce: priorNonce + position,
            shares: e.args.shares!,
            validatorPublicKey: e.args.publicKey!,
          },
          () => ({ operatorIds, domain }),
        ),
      });
    }

    const isValid = validations.every((r) => r.validation.isValid);
    const invalids = validations.filter((r) => !r.validation.isValid);

    return {
      isValid,
      status: isValid ? ('verified' as const) : ('invalid' as const),
      validations,
      invalids,
      ownerNonceAtBlock: priorNonce,
      block: Number(receipt.blockNumber),
    };
  } catch (e) {
    if (e instanceof UnverifiableEventError) {
      return unverifiableReport(e.message);
    }
    throw e;
  }
};
