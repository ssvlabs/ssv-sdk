import { MainnetV4SetterABI } from '@/abi/mainnet/v4/setter';
import type { ConfigReturnType } from '@/config/create';
import { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import {
  decodeSharesHex,
  parseSharesData,
} from '@/libs/ssv-keys/share-pop/codec';
import {
  SharePoPVerificationError,
  type SharePoPStep,
} from '@/libs/ssv-keys/share-pop/errors';
import { verifySharePoP } from '@/libs/ssv-keys/share-pop/verify';
import type { Address, Hex } from 'viem';
import { decodeEventLog, getAddress, isAddress } from 'viem';

/**
 * Event evidence for share proofs of possession (PoP).
 *
 * A node checks a ValidatorAdded event with the owner nonce it counts itself:
 * the owner's nonce before the block plus the owner's earlier ValidatorAdded
 * events of the registry contract in the same block, accepted or rejected.
 * The SDK rebuilds that number from the subgraph nonce at the previous block
 * (proven covered by the subgraph's indexed head) and the provider's complete
 * log response for the receipt block, cross-checked against the receipt.
 * Anything missing or inconsistent makes the verdict explicitly unverifiable,
 * never valid and never a guessed nonce. Not exported from the package.
 */

/** Evidence is missing or inconsistent; carries the reason. */
export class UnverifiableEventError extends Error {}

const unverifiable = (reason: string) => new UnverifiableEventError(reason);

export type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

export const settle = <T>(promise: Promise<T>): Promise<Settled<T>> =>
  promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );

/** True when `shares` are the PoP layout for their own operator count. */
export const isPoPEventShares = (
  shares: unknown,
  operatorCount: unknown,
): boolean => {
  if (typeof shares !== 'string' || typeof operatorCount !== 'number') {
    return false;
  }
  try {
    return (
      parseSharesData(decodeSharesHex(shares), operatorCount).layout === 'pop'
    );
  } catch {
    return false;
  }
};

const sameAddress = (a: unknown, b: unknown): boolean =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.toLowerCase() === b.toLowerCase();

const sameHex = (a: unknown, b: unknown): boolean =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.toLowerCase() === b.toLowerCase();

/** The registration domain events of this instance were signed for. */
export const instanceDomain = (config: ConfigReturnType) => {
  const chainId = config.chain?.id;
  const setter = config.contractAddresses?.setter;
  if (
    typeof chainId !== 'number' ||
    !Number.isSafeInteger(chainId) ||
    chainId < 1 ||
    typeof setter !== 'string' ||
    !isAddress(setter, { strict: false })
  ) {
    throw unverifiable(
      'the instance chain ID or SSV contract address is incomplete',
    );
  }
  return { chainId, contractAddress: getAddress(setter) };
};

/** The fields of a log this module reads (receipt or decoded response log). */
export interface EvidenceLog {
  address: string;
  topics: readonly (string | null)[];
  data: string;
  blockHash: string | null;
  blockNumber: bigint | null;
  transactionHash: string | null;
  logIndex: number | null;
  removed?: boolean;
}

export interface ValidatorAddedArgs {
  owner?: string;
  operatorIds?: readonly bigint[];
  publicKey?: string;
  shares?: string;
}

/** A response log of the block's ValidatorAdded events. */
export type ValidatorAddedLog = EvidenceLog & { args: ValidatorAddedArgs };

export interface EvidenceReceipt {
  status?: string;
  blockHash: string | null;
  blockNumber: bigint | null;
  transactionHash: string | null;
  logs?: readonly EvidenceLog[];
}

const decodeValidatorAdded = (
  log: EvidenceLog,
): ValidatorAddedArgs | undefined => {
  try {
    const event = decodeEventLog({
      abi: MainnetV4SetterABI,
      data: log.data as Hex,
      topics: log.topics as [Hex, ...Hex[]],
    });
    return event.eventName === 'ValidatorAdded'
      ? (event.args as ValidatorAddedArgs)
      : undefined;
  } catch {
    return undefined;
  }
};

/** The receipt's ValidatorAdded logs of the setter for the owner. */
const ownerReceiptLogs = (
  receipt: EvidenceReceipt,
  owner: string,
  setter: string,
) =>
  (receipt.logs ?? [])
    .map((log) => ({ log, args: decodeValidatorAdded(log) }))
    .filter(
      ({ log, args }) =>
        args !== undefined &&
        sameAddress(log.address, setter) &&
        sameAddress(args.owner, owner),
    );

/** True when the receipt holds a PoP ValidatorAdded of the setter for the owner. */
export const receiptHasPoPOwnerLog = (
  receipt: EvidenceReceipt,
  owner: string,
  setter: string,
): boolean =>
  ownerReceiptLogs(receipt, owner, setter).some(({ args }) =>
    isPoPEventShares(args!.shares, args!.operatorIds?.length),
  );

const sameLog = (a: EvidenceLog, b: EvidenceLog): boolean =>
  sameAddress(a.address, b.address) &&
  sameHex(a.data, b.data) &&
  sameHex(a.blockHash, b.blockHash) &&
  sameHex(a.transactionHash, b.transactionHash) &&
  a.topics.length === b.topics.length &&
  a.topics.every((topic, i) => sameHex(topic, b.topics[i]));

/**
 * The owner's ValidatorAdded logs of the setter in the receipt block, from
 * the provider's log response, in log-index order. Logs of other contracts
 * or owners are excluded. Throws `UnverifiableEventError` for a receipt of
 * another transaction than the requested one, a receipt whose status is not
 * success, removed logs in the response or the receipt, logs of another
 * block, logs without index, transaction or event data, conflicting logs at
 * one index, any receipt log of the owner that lacks its own transaction,
 * block or index or names another transaction or block than the receipt,
 * and any receipt log of the owner that the response lacks or contradicts.
 * Identical repeated logs count once. No identity field is taken from
 * another source when it is missing.
 */
export const canonicalOwnerLogs = <L extends ValidatorAddedLog>(
  requestedHash: string,
  receipt: EvidenceReceipt,
  response: readonly L[],
  owner: string,
  setter: string,
): L[] => {
  const { blockHash, blockNumber, transactionHash } = receipt;
  if (
    typeof blockHash !== 'string' ||
    typeof blockNumber !== 'bigint' ||
    typeof transactionHash !== 'string'
  ) {
    throw unverifiable(
      'the receipt lacks its block hash, block number or transaction hash (unproven provenance)',
    );
  }
  if (!sameHex(transactionHash, requestedHash)) {
    throw unverifiable(
      `the receipt names transaction ${transactionHash}, not the requested ${requestedHash} (unproven provenance)`,
    );
  }
  // A reverted transaction emits no events, so its logs prove nothing.
  if (receipt.status !== 'success') {
    throw unverifiable(
      `the receipt status is ${String(receipt.status)}, not success (reverted or unknown)`,
    );
  }

  const byIndex = new Map<number, L>();
  for (const log of response) {
    if (!sameAddress(log?.address, setter)) continue;
    const args = log.args;
    if (!args || typeof args.owner !== 'string') {
      throw unverifiable(
        'a ValidatorAdded log in the block response has incomplete event data (unproven provenance)',
      );
    }
    if (!sameAddress(args.owner, owner)) continue;
    if (log.removed === true) {
      throw unverifiable(
        `the block log response holds a removed log at index ${String(log.logIndex)}`,
      );
    }
    if (
      typeof log.logIndex !== 'number' ||
      typeof log.transactionHash !== 'string' ||
      typeof log.blockHash !== 'string' ||
      log.blockNumber === null ||
      log.blockNumber === undefined
    ) {
      throw unverifiable(
        'a log in the block response lacks its index, transaction hash or block (unproven provenance)',
      );
    }
    if (
      !sameHex(log.blockHash, blockHash) ||
      BigInt(log.blockNumber) !== blockNumber
    ) {
      throw unverifiable(
        `a log in the block response belongs to block ${log.blockHash} at height ${String(log.blockNumber)}, not the receipt block ${blockHash}`,
      );
    }
    if (
      !Array.isArray(args.operatorIds) ||
      typeof args.publicKey !== 'string' ||
      typeof args.shares !== 'string'
    ) {
      throw unverifiable(
        `the log at index ${log.logIndex} has incomplete event data (unproven provenance)`,
      );
    }
    const seen = byIndex.get(log.logIndex);
    if (!seen) {
      byIndex.set(log.logIndex, log);
    } else if (!sameLog(seen, log)) {
      throw unverifiable(
        `the block log response holds conflicting logs at index ${log.logIndex}`,
      );
    }
  }

  const receiptLogs = ownerReceiptLogs(receipt, owner, setter);
  for (const { log } of receiptLogs) {
    if (log.removed === true) {
      throw unverifiable(
        `the receipt holds a removed log at index ${String(log.logIndex)}`,
      );
    }
    if (
      typeof log.logIndex !== 'number' ||
      typeof log.transactionHash !== 'string' ||
      typeof log.blockHash !== 'string' ||
      typeof log.blockNumber !== 'bigint'
    ) {
      throw unverifiable(
        'a receipt log lacks its index, transaction hash or block (unproven provenance)',
      );
    }
    if (
      !sameHex(log.transactionHash, transactionHash) ||
      !sameHex(log.blockHash, blockHash) ||
      log.blockNumber !== blockNumber
    ) {
      throw unverifiable(
        `the receipt log at index ${log.logIndex} belongs to transaction ${log.transactionHash} in block ${log.blockHash} at height ${log.blockNumber}, not the receipt transaction ${transactionHash} in block ${blockHash} at height ${blockNumber} (unproven provenance)`,
      );
    }
    const match = byIndex.get(log.logIndex);
    if (!match) {
      throw unverifiable(
        `the receipt log at index ${log.logIndex} is missing from the block log response`,
      );
    }
    if (!sameLog(match, log)) {
      throw unverifiable(
        `the block log response conflicts with the receipt log at index ${log.logIndex}`,
      );
    }
  }
  for (const log of byIndex.values()) {
    if (
      sameHex(log.transactionHash, transactionHash) &&
      !receiptLogs.some(({ log: r }) => r.logIndex === log.logIndex)
    ) {
      throw unverifiable(
        `the block log response holds a log of this transaction at index ${log.logIndex} that the receipt lacks (conflict)`,
      );
    }
  }

  return [...byIndex.values()].sort((a, b) => a.logIndex! - b.logIndex!);
};

/**
 * The owner nonce before the receipt block: the historical subgraph answer
 * at the previous block, accepted only when the unpinned query shows an
 * indexed head at or after that block. An absent account is 0 only with
 * that evidence.
 */
export const ownerNonceBeforeBlock = async (
  config: ConfigReturnType,
  owner: Address,
  blockNumber: bigint,
  historical: Settled<{ nonce?: unknown } | undefined>,
): Promise<number> => {
  const prior = Number(blockNumber) - 1;
  if (!Number.isSafeInteger(prior) || prior < 0) {
    throw unverifiable(`no owner nonce exists before block ${blockNumber}`);
  }
  if (!historical.ok) {
    throw unverifiable(`the owner nonce query at block ${prior} failed`);
  }
  const nonce = historical.value?.nonce;
  if (typeof nonce !== 'number' || !Number.isSafeInteger(nonce) || nonce < 0) {
    throw unverifiable(`the owner nonce at block ${prior} is missing`);
  }
  let head: unknown;
  try {
    head = (await config.api.getOwnerNonce({ owner }))?.blockNumber;
  } catch {
    throw unverifiable(
      'the subgraph indexed head could not be read, so the owner nonce is not proven',
    );
  }
  if (typeof head !== 'number' || !Number.isSafeInteger(head)) {
    throw unverifiable('the subgraph indexed head is unknown');
  }
  if (head < prior) {
    throw unverifiable(
      `the subgraph indexed head ${head} is behind block ${prior}, so its owner nonce is not proven`,
    );
  }
  return nonce;
};

/** The owner's ValidatorAdded logs of the setter in one block, as today. */
export const fetchOwnerBlockLogs = (
  config: ConfigReturnType,
  owner: Address,
  blockNumber: bigint,
) =>
  config.publicClient.getContractEvents({
    abi: MainnetV4SetterABI,
    address: config.contractAddresses.setter,
    eventName: 'ValidatorAdded',
    args: {
      owner,
    },
    fromBlock: blockNumber,
    toBlock: blockNumber,
  });

export type PoPEventVerdict =
  | {
      status: 'verified';
      ownerNonce: number;
      sharesPublicKeys: string[];
      encryptedKeys: string[];
    }
  | {
      status: 'invalid';
      reason: string;
      failedStep: SharePoPStep;
      operatorId?: bigint;
      ownerNonce: number;
    }
  | { status: 'unverifiable'; reason: string };

/**
 * Verdict for a PoP receipt target: the target must be a log of the setter;
 * its owner, the block's log response and the subgraph nonce give the
 * logical nonce; then the five ordered checks run with the instance domain.
 */
export const verifyPoPReceiptTarget = async (
  config: ConfigReturnType,
  requestedHash: string,
  receipt: EvidenceReceipt,
  target: EvidenceLog,
  args: Required<ValidatorAddedArgs>,
): Promise<PoPEventVerdict> => {
  try {
    const domain = instanceDomain(config);
    if (!sameAddress(target.address, domain.contractAddress)) {
      throw unverifiable(
        `the event was emitted by ${target.address}, not this instance's SSV contract (setter) ${domain.contractAddress}`,
      );
    }
    if (typeof receipt.blockNumber !== 'bigint') {
      throw unverifiable(
        'the receipt lacks its block number (unproven provenance)',
      );
    }
    const owner = getAddress(args.owner);
    let response: ValidatorAddedLog[];
    try {
      response = (await fetchOwnerBlockLogs(
        config,
        owner,
        receipt.blockNumber,
      )) as unknown as ValidatorAddedLog[];
    } catch {
      throw unverifiable('the block log request failed');
    }
    const logs = canonicalOwnerLogs(
      requestedHash,
      receipt,
      response,
      owner,
      domain.contractAddress,
    );
    const position = logs.findIndex((log) => log.logIndex === target.logIndex);
    if (position < 0) {
      throw unverifiable(
        'the target log is missing from the block log response',
      );
    }
    const historical = await settle(
      config.api.getOwnerNonce({
        owner,
        block: Number(receipt.blockNumber) - 1,
      }),
    );
    const prior = await ownerNonceBeforeBlock(
      config,
      owner,
      receipt.blockNumber,
      historical,
    );
    const ownerNonce = prior + position;
    try {
      await verifySharePoP(args.shares, {
        chainId: domain.chainId,
        contractAddress: domain.contractAddress,
        ownerAddress: owner,
        ownerNonce,
        validatorPublicKey: args.publicKey,
        operatorIds: args.operatorIds,
      });
    } catch (e) {
      if (!(e instanceof SharePoPVerificationError)) throw e;
      return {
        status: 'invalid',
        reason: e.message,
        failedStep: e.failedStep,
        ...(e.operatorId === undefined ? {} : { operatorId: e.operatorId }),
        ownerNonce,
      };
    }
    const { sharesPublicKeys, encryptedKeys } =
      new KeySharesItem().buildSharesFromBytes(
        args.shares,
        args.operatorIds.length,
      );
    return { status: 'verified', ownerNonce, sharesPublicKeys, encryptedKeys };
  } catch (e) {
    if (e instanceof UnverifiableEventError) {
      return { status: 'unverifiable', reason: e.message };
    }
    throw e;
  }
};
