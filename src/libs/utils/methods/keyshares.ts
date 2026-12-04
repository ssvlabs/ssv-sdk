import { MainnetV4SetterABI } from '@/abi/mainnet/v4/setter';
import type { ConfigReturnType } from '@/config/create';
import { canAccountUseOperator } from '@/libs/operator/methods';
import { KeyShares } from '@/libs/ssv-keys/KeyShares/KeyShares';
import {
  isPoPKeySharesItem,
  KeySharesItem,
} from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import type { IKeySharesPartialPayload } from '@/libs/ssv-keys/interfaces';
import {
  itemLayout,
  KeySharesFileError,
  ownedInput,
  payloadLayout,
  preparePoPItem,
} from '@/libs/ssv-keys/share-pop/file';
import {
  snapshotPayload,
  type SharePoPSnapshot,
} from '@/libs/ssv-keys/share-pop/metadata';
import { verifySharePoP } from '@/libs/ssv-keys/share-pop/verify';
import {
  isPoPEventShares,
  verifyPoPReceiptTarget,
} from '@/libs/utils/methods/keyshare-events';
import type {
  MainnetEvent,
  ValidatorAddedEvent,
} from '@/types/contract-interactions';
import type { Operator } from '@/types/operator';
import {
  ensureNoKeysharesErrors,
  ensureValidatorsUniqueness,
  isKeySharesItem,
  KeysharesValidationError,
  KeysharesValidationErrors,
  validateConsistentOperatorIds,
  validateConsistentOperatorPublicKeys,
} from '@/utils/keyshares';
import { sortNumbers } from '@/utils/number';
import { isEqual } from 'lodash-es';
import type { Address, Hash } from 'viem';
import { bytesToHex, decodeEventLog, isAddressEqual } from 'viem';

type ValidatedKeysharesArgs = {
  keyshares: string | object | IKeySharesPartialPayload[];
  operatorIds: string[];
  ownerAddress?: Address;
};

const isKeySharesPayload = (
  value: unknown,
): value is IKeySharesPartialPayload => {
  return (
    !!value &&
    typeof value === 'object' &&
    'sharesData' in value &&
    'publicKey' in value &&
    'operatorIds' in value
  );
};

const isKeySharesPayloadList = (
  value: unknown,
): value is IKeySharesPartialPayload[] => {
  return Array.isArray(value) && value.every(isKeySharesPayload);
};

/** A pre-registration entry, classified before any status or nonce query. */
type Entry =
  | { kind: 'legacy'; item: KeySharesItem }
  | { kind: 'bare'; item: KeySharesItem }
  | { kind: 'metadata'; item: KeySharesItem; snapshot: SharePoPSnapshot };

type NotRegistrableKeyshares = {
  item: KeySharesItem;
  reason: string;
};

const LEGACY_NOT_REGISTRABLE =
  'Legacy layout keyshares cannot be registered with this SDK version; use @ssv-labs/ssv-sdk 1.1.0 to register them';

const layoutError = (index: number) =>
  new KeySharesFileError(
    `Keyshares entry ${index} shares data fit neither the legacy nor the PoP layout for its operator count`,
  );

/** An item holding exactly a checked metadata-bearing payload snapshot. */
const itemFromSnapshot = (snapshot: SharePoPSnapshot): KeySharesItem => {
  const { metadata, context } = snapshot;
  const item = new KeySharesItem();
  item.data.update({
    ownerAddress: metadata.ownerAddress,
    ownerNonce: metadata.ownerNonce,
    publicKey: context.validatorPublicKey,
    chainId: metadata.chainId,
    contractAddress: metadata.contractAddress,
  });
  item.payload.update({
    publicKey: context.validatorPublicKey,
    operatorIds: context.operatorIds.map((id) => Number(id)),
    sharesData: bytesToHex(snapshot.sharesData),
  });
  return item;
};

/**
 * Payload list: legacy length, genuinely bare PoP (no own `registration`) or
 * metadata-bearing PoP (complete `registration`, snapshotted here). A present
 * but invalid envelope or any other length throws.
 */
const entriesFromPayloads = (payloads: IKeySharesPartialPayload[]) => {
  const entries = payloads.map((payload, index): Entry => {
    const layout = payloadLayout(payload);
    if (layout === 'unknown') throw layoutError(index);
    const snapshot = layout === 'pop' ? snapshotPayload(payload) : undefined;
    if (snapshot) {
      return { kind: 'metadata', item: itemFromSnapshot(snapshot), snapshot };
    }
    const item = new KeySharesItem();
    item.payload.update(payload);
    return { kind: layout === 'legacy' ? 'legacy' : 'bare', item };
  });

  ensureValidatorsUniqueness(entries.map(({ item }) => item));

  return entries;
};

/**
 * Items (direct or read from a file): legacy layout, or PoP with its complete
 * recorded envelope. Never bare.
 */
const entriesFromItems = (items: KeySharesItem[]) =>
  items.map((item, index): Entry => {
    const layout = itemLayout(item);
    if (layout === 'legacy' && !isPoPKeySharesItem(item)) {
      return { kind: 'legacy', item };
    }
    if (layout !== 'pop') throw layoutError(index);
    return { kind: 'metadata', item, snapshot: preparePoPItem(item).snapshot };
  });

const isKeySharesItemList = (value: unknown): value is KeySharesItem[] =>
  Array.isArray(value) && value.length > 0 && value.every(isKeySharesItem);

/**
 * A metadata-bearing entry must be bound to this instance's network and the
 * effective registering owner; then its proofs are fully verified.
 */
const verifyMetadataEntry = async (
  config: ConfigReturnType,
  snapshot: SharePoPSnapshot,
  account: Address,
  index: number,
) => {
  const { metadata } = snapshot;
  const chainId = config.chain?.id;
  const setter = config.contractAddresses?.setter;
  if (
    chainId !== metadata.chainId ||
    typeof setter !== 'string' ||
    setter.toLowerCase() !== metadata.contractAddress.toLowerCase()
  ) {
    throw new KeySharesFileError(
      `Keyshares entry ${index} was signed for chain ${metadata.chainId} and contract ${metadata.contractAddress}, but this instance registers on chain ${String(chainId)} with contract ${String(setter)}`,
    );
  }
  if (!isAddressEqual(metadata.ownerAddress as Address, account)) {
    throw new KeySharesFileError(
      `Keyshares entry ${index} was signed for owner ${metadata.ownerAddress}, not the registering owner ${account}`,
    );
  }
  await verifySharePoP(snapshot.sharesData, snapshot.context);
};

export const validateSharesPreRegistration = async (
  config: ConfigReturnType,
  args: ValidatedKeysharesArgs,
) => {
  // One owned copy of the structured input before any await: classification,
  // verification, status lookups and the returned items use only it.
  // Direct items are returned as owned copies.
  const keyshares =
    typeof args.keyshares === 'string'
      ? args.keyshares
      : ownedInput(args.keyshares);
  const operatorIds = ownedInput(args.operatorIds);
  const { ownerAddress } = args;
  const account = ownerAddress ?? config.walletClient?.account?.address;

  if (!account) {
    throw new Error(
      'ownerAddress is required when walletClient.account.address is not available',
    );
  }

  const { operators } = await config.api.getOperators({ operatorIds });
  if (operators.length !== operatorIds.length) {
    throw new KeysharesValidationError(
      KeysharesValidationErrors.OperatorDoesNotExist,
    );
  }

  // Classify every entry before any status or nonce query.
  let entries: Entry[];
  if (isKeySharesPayloadList(keyshares)) {
    entries = entriesFromPayloads(keyshares);
    const shareOperatorIds = validateConsistentOperatorIds(
      entries.map(({ item }) => item),
    );
    const sortedOperatorIds = sortNumbers(
      operators.map((operator) => Number(operator.id)),
    );

    if (
      !isEqual(sortNumbers(shareOperatorIds), sortNumbers(sortedOperatorIds))
    ) {
      throw new KeysharesValidationError(
        KeysharesValidationErrors.ClusterMismatch,
      );
    }
  } else if (isKeySharesItem(keyshares) || isKeySharesItemList(keyshares)) {
    const items = Array.isArray(keyshares) ? [...keyshares] : [keyshares];
    await checkKeysharesItems({ account, operators, shares: items });
    entries = entriesFromItems(items);
  } else {
    entries = entriesFromItems(
      await validateKeysharesJSON({ account, operators, keyshares }),
    );
  }

  // Metadata-bearing entries: bound domain and owner, full verification,
  // each independently of its neighbors.
  for (const [index, entry] of entries.entries()) {
    if (entry.kind === 'metadata') {
      await verifyMetadataEntry(config, entry.snapshot, account, index);
    }
  }

  const notRegistrable: NotRegistrableKeyshares[] = entries
    .filter((entry) => entry.kind === 'legacy')
    .map(({ item }) => ({ item, reason: LEGACY_NOT_REGISTRABLE }));
  const registrable = entries.filter((entry) => entry.kind !== 'legacy');
  const result = {
    available: [] as KeySharesItem[],
    registered: [] as KeySharesItem[],
    incorrect: [] as KeySharesItem[],
    /** Structurally accepted bare PoP entries, also listed in `available`. */
    unverified: [] as KeySharesItem[],
    notRegistrable,
  };
  // Legacy-only input: nothing to register, nothing to look up.
  if (!registrable.length) return result;

  const statuses = await Promise.all(
    registrable.map((entry) => {
      return config.api
        .getValidator({ id: entry.item.data.publicKey as `0x${string}` })
        .then(({ validator }) => [entry, Boolean(validator)] as const);
    }),
  );

  if (
    !notRegistrable.length &&
    statuses.every(([, isRegistered]) => isRegistered)
  ) {
    throw new Error('All validators are already registered');
  }

  // Freshness over the ordered unregistered metadata-bearing subsequence;
  // bare entries neither supply nor receive a nonce.
  const needsNonce = statuses.some(
    ([entry, isRegistered]) => entry.kind === 'metadata' && !isRegistered,
  );
  const nonce = needsNonce
    ? await config.api.getOwnerNonce({ owner: account }).then(({ nonce }) => {
        if (typeof nonce !== 'number') {
          throw new Error('Failed to get owner nonce');
        }
        return nonce;
      })
    : null;

  let i = 0;
  for (const [entry, isRegistered] of statuses) {
    if (isRegistered) {
      result.registered.push(entry.item);
    } else if (entry.kind === 'bare') {
      result.available.push(entry.item);
      result.unverified.push(entry.item);
    } else if (
      entry.kind === 'metadata' &&
      nonce! + i === entry.snapshot.metadata.ownerNonce
    ) {
      i++;
      result.available.push(entry.item);
    } else {
      result.incorrect.push(entry.item);
    }
  }
  const sharesWithStatuses = result;

  if (!sharesWithStatuses.available.length) {
    if (notRegistrable.length) return result;
    throw new Error(
      `No available keyshares to register. ${sharesWithStatuses.incorrect.length} keyshares have incorrect nonce and ${sharesWithStatuses.registered.length} are already registered`,
    );
  }

  const limit = await config.contract.ssv.read.getValidatorsPerOperatorLimit();

  for (const operator of operators) {
    if (!(await canAccountUseOperator(config, operator, account))) {
      throw new Error(
        `Operator ${operator.id} is private and the account is not whitelisted`,
      );
    }
    if (
      Number(operator.validatorCount) + sharesWithStatuses.available.length >
      limit
    ) {
      throw new Error(
        `Operator ${operator.id} has reached the limit of ${limit} validators`,
      );
    }
  }

  return sharesWithStatuses;
};

type ValidatedKeysharesJSONArgs = {
  account: Address;
  operators: Pick<Operator, 'id' | 'publicKey'>[];
  keyshares: string | object;
};
/**
 * Checks shared by file and item inputs. Legacy items keep the existing σ
 * check against the account; PoP items were fully verified when read or
 * created and must record the account as their owner.
 */
const checkKeysharesItems = async ({
  account,
  operators,
  shares,
}: {
  account: Address;
  operators: Pick<Operator, 'id' | 'publicKey'>[];
  shares: KeySharesItem[];
}) => {
  ensureNoKeysharesErrors(shares);
  ensureValidatorsUniqueness(shares);
  validateConsistentOperatorPublicKeys(shares, operators);

  await Promise.all(
    shares.map(async (share, index) => {
      if (isPoPKeySharesItem(share)) {
        const { metadata } = preparePoPItem(share).snapshot;
        if (!isAddressEqual(metadata.ownerAddress as Address, account)) {
          throw new KeySharesFileError(
            `Keyshares entry ${index} was signed for owner ${metadata.ownerAddress}, not the registering owner ${account}`,
          );
        }
        return;
      }
      return share.validateSingleShares(share.payload.sharesData, {
        ownerAddress: account,
        ownerNonce: share.data.ownerNonce || 0,
        publicKey: share.data.publicKey || '',
      });
    }),
  );

  const shareOperatorIds = validateConsistentOperatorIds(shares);
  const operatorIds = sortNumbers(
    operators.map((operator) => Number(operator.id)),
  );

  if (!isEqual(sortNumbers(shareOperatorIds), sortNumbers(operatorIds))) {
    throw new KeysharesValidationError(
      KeysharesValidationErrors.ClusterMismatch,
    );
  }
};

export const validateKeysharesJSON = async ({
  account,
  operators,
  keyshares,
}: ValidatedKeysharesJSONArgs) => {
  // The operators are checked after awaits, so they are copied before the
  // first one; KeyShares.fromJson copies the file.
  const ownedOperators = ownedInput(operators);
  const shares = (await KeyShares.fromJson(keyshares)).list();

  await checkKeysharesItems({ account, operators: ownedOperators, shares });

  return shares;
};

/**
 * Reads the first ValidatorAdded event of a transaction receipt. A legacy
 * layout event keeps the parse-only result (`false` without an event). A PoP
 * layout event is verified with its owner, the instance's chain ID and SSV
 * contract and the owner nonce proven from the block's logs and the
 * subgraph; the result names `verified`, `invalid` or `unverifiable`.
 */
export const validateEvent = async (config: ConfigReturnType, hash: Hash) => {
  const receipt = await config.publicClient.waitForTransactionReceipt({ hash });
  let target:
    | { log: (typeof receipt.logs)[number]; event: ValidatorAddedEvent }
    | undefined;
  for (const log of receipt.logs) {
    try {
      const event = decodeEventLog({
        abi: MainnetV4SetterABI,
        data: log.data,
        topics: log.topics,
      }) as MainnetEvent;
      if (!target && event.eventName === 'ValidatorAdded') {
        target = { log, event: event as ValidatorAddedEvent };
      }
    } catch (e) {
      console.error(e);
    }
  }
  if (!target) return false;

  const { args } = target.event;
  if (!isPoPEventShares(args.shares, args.operatorIds.length)) {
    return new KeySharesItem().buildSharesFromBytes(
      args.shares,
      args.operatorIds.length,
    );
  }
  return verifyPoPReceiptTarget(config, hash, receipt, target.log, {
    owner: args.owner,
    operatorIds: args.operatorIds,
    publicKey: args.publicKey,
    shares: args.shares,
  });
};
