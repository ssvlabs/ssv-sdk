import type { ConfigReturnType } from '@/config';
import type { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import type {
  IKeySharesPartialData,
  IKeySharesPartialPayload,
  IOperator,
} from '@/libs/ssv-keys/interfaces';
import {
  fileItemOf,
  KeySharesFileError,
  ownedInput,
  LEGACY_WRITE_REFUSAL,
  payloadLayout,
  POP_FILE_VERSION,
  preparePoPItem,
  writerContextProblem,
  type PoPFileItem,
} from '@/libs/ssv-keys/share-pop/file';
import {
  snapshotPayload,
  type SharePoPSnapshot,
} from '@/libs/ssv-keys/share-pop/metadata';
import { resolveShareNetworkByInstance } from '@/libs/ssv-keys/share-pop/networks';
import { verifySharePoP } from '@/libs/ssv-keys/share-pop/verify';
import { isKeySharesItem } from '@/utils';

export type KeySharesFileShare = {
  data: IKeySharesPartialData;
  payload: IKeySharesPartialPayload;
};

type SerializedKeySharesFile = {
  version: typeof POP_FILE_VERSION;
  createdAt: string;
  shares: PoPFileItem[];
};

type WriteKeysharesFileArgs = {
  path: string;
  shares: Array<KeySharesItem | KeySharesFileShare | IKeySharesPartialPayload>;
  ownerAddress?: string;
  nonce?: number;
  operators?: IOperator[];
};

const isKeySharesFileShare = (share: unknown): share is KeySharesFileShare => {
  return (
    !!share &&
    typeof share === 'object' &&
    'data' in share &&
    'payload' in share
  );
};

const isPayloadOnlyShare = (
  share: unknown,
): share is IKeySharesPartialPayload => {
  return (
    !!share &&
    typeof share === 'object' &&
    'sharesData' in share &&
    'publicKey' in share &&
    'operatorIds' in share &&
    !('data' in share) &&
    !('payload' in share)
  );
};

const toWebappOperatorKey = (operatorKey: string) => {
  // Webapp-ready operator keys are base64-encoded PEM strings ("-----BEGIN..." => "LS0tLS1CRUdJTi...").
  if (operatorKey.startsWith('LS0tLS1CRUdJTi')) {
    return operatorKey;
  }

  return Buffer.from(operatorKey, 'utf-8').toString('base64');
};

const buildOperatorMap = async (
  config: ConfigReturnType,
  payloadOperatorIds: number[][],
  providedOperators?: IOperator[],
) => {
  if (providedOperators) {
    return new Map(
      providedOperators.map((operator) => [
        operator.id,
        {
          ...operator,
          operatorKey: toWebappOperatorKey(operator.operatorKey),
        } satisfies IOperator,
      ]),
    );
  }

  if (!payloadOperatorIds.length) {
    return new Map<number, IOperator>();
  }

  const uniqueOperatorIds = [...new Set(payloadOperatorIds.flat())];
  const { operators } = await config.api.getOperators({
    operatorIds: uniqueOperatorIds.map(String),
  });

  if (operators.length !== uniqueOperatorIds.length) {
    throw new Error(
      'writeKeysharesFile could not fetch all operators required to build the webapp keyshares format.',
    );
  }

  return new Map(
    operators.map((operator) => [
      Number(operator.id),
      {
        id: Number(operator.id),
        operatorKey: toWebappOperatorKey(operator.publicKey),
      } satisfies IOperator,
    ]),
  );
};

/** One input share, snapshotted and checked before any await. */
type PreparedShare = {
  snapshot: SharePoPSnapshot;
  /** Complete for items; payloads still need their operators. */
  fileItem?: PoPFileItem;
};

const legacyRefusal = (index: number) =>
  new KeySharesFileError(
    `writeKeysharesFile: keyshares item ${index} is in the legacy layout; ${LEGACY_WRITE_REFUSAL}`,
  );

const checkWriterContext = (
  snapshot: SharePoPSnapshot,
  index: number,
  args: WriteKeysharesFileArgs,
) => {
  const problem = writerContextProblem(
    snapshot.metadata,
    index,
    args.ownerAddress,
    args.nonce,
  );
  if (problem) throw new KeySharesFileError(`writeKeysharesFile: ${problem}`);
};

/**
 * Synchronous classification and snapshot of one share. A KeySharesItem or
 * `{ data, payload }` object must be a PoP item with its complete recorded
 * envelope; a payload with `registration` uses it; a genuinely bare payload
 * (no own `registration`) takes the writer owner, `nonce + index` and the
 * instance's network. Supplied writer context must equal recorded metadata.
 */
const prepareShare = (
  config: ConfigReturnType,
  share: KeySharesItem | KeySharesFileShare | IKeySharesPartialPayload,
  index: number,
  args: WriteKeysharesFileArgs,
): PreparedShare => {
  if (isKeySharesItem(share) || isKeySharesFileShare(share)) {
    const layout = payloadLayout((share as { payload: unknown }).payload);
    if (layout === 'legacy') throw legacyRefusal(index);
    const { snapshot, fileItem } = preparePoPItem(share);
    checkWriterContext(snapshot, index, args);
    return { snapshot, fileItem };
  }

  if (!isPayloadOnlyShare(share)) {
    throw new Error(
      'writeKeysharesFile received an unsupported keyshares shape.',
    );
  }

  const layout = payloadLayout(share);
  if (layout === 'legacy') throw legacyRefusal(index);
  if (layout !== 'pop') {
    throw new KeySharesFileError(
      `writeKeysharesFile: keyshares item ${index} shares data fit neither layout for its operator count`,
    );
  }

  const recorded = snapshotPayload(share);
  if (recorded) {
    checkWriterContext(recorded, index, args);
    return { snapshot: recorded };
  }

  if (!args.ownerAddress || typeof args.nonce !== 'number') {
    throw new Error(
      'writeKeysharesFile requires ownerAddress and nonce when shares contain payload-only keyshares.',
    );
  }
  const network = resolveShareNetworkByInstance(
    config?.chain?.id,
    config?.contractAddresses?.setter,
  );
  const snapshot = snapshotPayload({
    sharesData: share.sharesData,
    publicKey: share.publicKey,
    operatorIds: share.operatorIds,
    registration: {
      ownerAddress: args.ownerAddress,
      ownerNonce: args.nonce + index,
      chainId: network.chainId,
      contractAddress: network.contractAddress,
    },
  }) as SharePoPSnapshot;
  return { snapshot };
};

const payloadFileItem = (
  snapshot: SharePoPSnapshot,
  operatorMap: Map<number, IOperator>,
): PoPFileItem => {
  const operators = snapshot.context.operatorIds.map((operatorId) => {
    const operator = operatorMap.get(Number(operatorId));
    if (!operator) {
      throw new Error(
        `writeKeysharesFile could not resolve operator ${operatorId} for the webapp keyshares format.`,
      );
    }
    return { id: Number(operatorId), operatorKey: operator.operatorKey };
  });
  return fileItemOf(snapshot, operators);
};

const getParentDirectory = (filePath: string) => {
  const normalizedPath = filePath.replace(/\\/g, '/');
  const lastSeparatorIndex = normalizedPath.lastIndexOf('/');

  if (lastSeparatorIndex === -1) {
    return '.';
  }

  if (lastSeparatorIndex === 0) {
    return normalizedPath[0];
  }

  return normalizedPath.slice(0, lastSeparatorIndex);
};

export const writeKeysharesFile = async (
  config: ConfigReturnType,
  args: WriteKeysharesFileArgs,
): Promise<void> => {
  const { path, shares } = args;

  if (!shares.length) {
    throw new Error(
      'writeKeysharesFile requires at least one keyshares item to write a file.',
    );
  }

  // Every share is snapshotted and checked before the first await, so later
  // caller mutation cannot reach the output; then every snapshot is fully
  // verified; only then are operators resolved and the file written.
  const prepared = shares.map((share, index) =>
    prepareShare(config, share, index, args),
  );
  // Supplied operators and the payload operator IDs for the lookup are also
  // taken before the first await.
  const providedOperators =
    args.operators === undefined ? undefined : ownedInput(args.operators);
  const payloadOperatorIds = prepared
    .filter(({ fileItem }) => fileItem === undefined)
    .map(({ snapshot }) => snapshot.context.operatorIds.map(Number));
  for (const { snapshot } of prepared) {
    await verifySharePoP(snapshot.sharesData, snapshot.context);
  }
  const operatorMap = await buildOperatorMap(
    config,
    payloadOperatorIds,
    providedOperators,
  );
  const normalizedShares = prepared.map(
    ({ snapshot, fileItem }) =>
      fileItem ?? payloadFileItem(snapshot, operatorMap),
  );
  const keySharesFile: SerializedKeySharesFile = {
    version: POP_FILE_VERSION,
    createdAt: new Date().toISOString(),
    shares: normalizedShares,
  };
  const { mkdir, writeFile } = await import('node:fs/promises');

  await mkdir(getParentDirectory(path), { recursive: true });
  await writeFile(path, JSON.stringify(keySharesFile, null, 2), {
    encoding: 'utf-8',
  });
};
