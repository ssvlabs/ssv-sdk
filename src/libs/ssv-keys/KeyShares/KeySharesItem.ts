import { IsOptional, ValidateNested, validateSync } from 'class-validator';
import { bytesToHex, getAddress } from 'viem';
import { validateSignature } from '../helpers/web3.helper';

import type { IKeySharesPartialData } from '@/libs/ssv-keys/interfaces';
import { KeySharesData } from '@/libs/ssv-keys/KeyShares/KeySharesData/KeySharesData';
import { SSVKeysException } from '../exceptions/base';
import { OwnerNonceFormatError } from '../exceptions/keystore';
import { KeySharesPayload } from './KeySharesData/KeySharesPayload';
import {
  decodeSharesHex,
  legacySharesLength,
  parseSharesData,
  popSharesLength,
} from '../share-pop/codec';
import { SUPPORTED_OPERATOR_COUNTS } from '../share-pop/constants';
import { SharePoPVerificationError } from '../share-pop/errors';
import {
  resolveShareNetworkByName,
  type ShareCreationNetworkName,
} from '../share-pop/networks';
import {
  hasVerificationRecord,
  itemLayout,
  KeySharesFileError,
  ownedInput,
  preparePoPItem,
  recordVerifiedItem,
  verifiedFileItem,
  type ItemLayout,
} from '../share-pop/file';
import { registrationSignatureData } from '../share-pop/message';
import { verifySharePoP } from '../share-pop/verify';

export interface IKeySharesFromSignatureData {
  ownerAddress: string;
  ownerNonce: number;
  publicKey: string;
  /**
   * Required to verify PoP layout shares, ignored for the legacy layout: the
   * operator IDs in payload order (positive uint64 values; a JS number must be
   * a safe integer) and the network the proofs were made for, by name.
   */
  pop?: {
    operatorIds: ReadonlyArray<number | bigint>;
    network: ShareCreationNetworkName;
  };
}

/** The registration domain of PoP shares, from a trusted source only. */
export interface SharesDomain {
  chainId: number | bigint;
  contractAddress: string;
}

/** Verification context assembled for PoP shares. */
export interface SharesPoPContext {
  operatorIds: ReadonlyArray<number | bigint>;
  domain: SharesDomain;
}

const POP_OPERATOR_COUNT_BY_LENGTH = new Map(
  SUPPORTED_OPERATOR_COUNTS.map((n) => [popSharesLength(n), n]),
);

const LEGACY_LENGTHS = new Set(
  SUPPORTED_OPERATOR_COUNTS.map((n) => legacySharesLength(n)),
);

/** Byte length of `shares` (hex, with or without 0x); undefined if not hex. */
const sharesByteLength = (shares: unknown): number | undefined => {
  if (typeof shares !== 'string') return undefined;
  const body = shares.startsWith('0x') ? shares.slice(2) : shares;
  if (body.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(body)) return undefined;
  return body.length / 2;
};

/**
 * The operator count when `shares` (hex, with or without 0x) has the PoP
 * length of a supported committee size, otherwise undefined. No supported
 * PoP length is also a legacy length, so the layout needs no context.
 */
export const popOperatorCount = (shares: unknown): number | undefined => {
  const length = sharesByteLength(shares);
  return length === undefined
    ? undefined
    : POP_OPERATOR_COUNT_BY_LENGTH.get(length);
};

const contextError = (detail: string) =>
  new SharePoPVerificationError('context', detail);

/**
 * The caller's named PoP context. Only `operatorIds` and a network name are
 * accepted: a chain ID or contract address can never be supplied, so proofs
 * are only checked against an entry of the SDK's network table.
 */
export const resolvePoPSelection = (pop: unknown): SharesPoPContext => {
  if (pop === undefined || pop === null) {
    throw contextError(
      'PoP layout shares need the pop context to be verified: operatorIds in payload order and the network name',
    );
  }
  if (typeof pop !== 'object' || Array.isArray(pop)) {
    throw contextError(
      'the pop context must be an object with operatorIds and network',
    );
  }
  const extra = Object.keys(pop).filter(
    (key) => key !== 'operatorIds' && key !== 'network',
  );
  if (extra.length) {
    throw contextError(
      `the pop context takes only operatorIds and a network name, not ${extra.join(', ')}: a chain ID or contract address cannot be supplied`,
    );
  }
  const { operatorIds, network } = pop as Record<string, unknown>;
  if (operatorIds === undefined) {
    throw contextError('the pop context is missing operatorIds');
  }
  if (network === undefined) {
    throw contextError('the pop context is missing network');
  }
  if (!Array.isArray(operatorIds)) {
    throw contextError('the pop context operatorIds must be an array');
  }
  let resolved;
  try {
    resolved = resolveShareNetworkByName(network);
  } catch (e) {
    throw contextError(
      `the pop context network is not accepted: ${(e as Error).message}`,
    );
  }
  return {
    operatorIds: [...operatorIds] as (number | bigint)[],
    domain: {
      chainId: resolved.chainId,
      contractAddress: resolved.contractAddress,
    },
  };
};

/**
 * Full ordered verification of PoP shares (length, encodings, σ,
 * reconstruction, proofs) for the owner, logical nonce and domain. Rejects
 * with a `SharePoPVerificationError` naming the failed step. Not exported
 * from the package.
 */
export const verifyPoPShares = (
  shares: string,
  signatureData: Pick<
    IKeySharesFromSignatureData,
    'ownerAddress' | 'ownerNonce' | 'publicKey'
  >,
  context: SharesPoPContext,
): Promise<unknown> => {
  assertOwnerNonce(signatureData.ownerNonce);
  return verifySharePoP(
    typeof shares === 'string' && !shares.startsWith('0x')
      ? `0x${shares}`
      : shares,
    {
      chainId: context.domain.chainId,
      contractAddress: context.domain.contractAddress,
      ownerAddress: signatureData.ownerAddress,
      ownerNonce: signatureData.ownerNonce,
      validatorPublicKey: signatureData.publicKey,
      operatorIds: context.operatorIds,
    },
  );
};

/** σ width in hex characters (96 bytes). */
const SIGNATURE_LENGTH = 192;

/**
 * The owner nonce must be a nonnegative safe integer: σ signs it modulo
 * 65,536, which an unsafe (already rounded) JS number cannot represent.
 */
const assertOwnerNonce = (ownerNonce: number): void => {
  if (!Number.isSafeInteger(ownerNonce) || ownerNonce < 0) {
    throw new OwnerNonceFormatError(
      ownerNonce,
      'Owner nonce is not positive integer',
    );
  }
};

/**
 * Key shares file data interface.
 */
export class KeySharesItem {
  @IsOptional()
  @ValidateNested()
  public data: KeySharesData;

  @IsOptional()
  @ValidateNested()
  public payload: KeySharesPayload;

  @IsOptional()
  public error: SSVKeysException | undefined = undefined;

  constructor() {
    this.data = new KeySharesData();
    this.payload = new KeySharesPayload();
  }

  /**
   * Validate shares signed for the owner and nonce. PoP layout shares (the
   * length of a supported committee size) get the full ordered check and
   * need `pop`; the legacy layout keeps its σ check and ignores `pop`.
   * Bytes of any other length are rejected at the length step.
   */
  async validateSingleShares(
    shares: string,
    fromSignatureData: IKeySharesFromSignatureData,
  ): Promise<void> {
    const { ownerAddress, ownerNonce, publicKey } = fromSignatureData;

    if (popOperatorCount(shares) !== undefined) {
      // Context and IDs are resolved and copied before the first await, so
      // later caller changes cannot reach the verdict.
      assertOwnerNonce(ownerNonce);
      const context = resolvePoPSelection(ownedInput(fromSignatureData.pop));
      await verifyPoPShares(
        shares,
        { ownerAddress, ownerNonce, publicKey },
        context,
      );
      return;
    }

    assertOwnerNonce(ownerNonce);

    const address = getAddress(ownerAddress);

    // Neither layout: truncated or padded bytes must not pass on σ alone.
    const length = sharesByteLength(shares);
    if (length === undefined || !LEGACY_LENGTHS.has(length)) {
      throw new SharePoPVerificationError(
        'length',
        `shares data ${length === undefined ? 'are not hex bytes' : `of ${length} bytes`} fit neither the legacy layout (96 + 304n bytes) nor the PoP layout (96 + 400n bytes) for ${SUPPORTED_OPERATOR_COUNTS.join(', ')} operators`,
        length === undefined ? {} : { actualLength: length },
      );
    }

    const signaturePt = shares.replace('0x', '').substring(0, SIGNATURE_LENGTH);

    await validateSignature(
      registrationSignatureData(address, ownerNonce),
      `0x${signaturePt}`,
      publicKey,
    );
  }

  /**
   * Build shares from bytes string and operators list length.
   * The layout follows from the length alone: 96 + 304n bytes (legacy) or
   * 96 + 400n bytes (PoP); any other length is rejected. Returns the n share
   * public keys (0x hex) and the n 256-byte ciphertexts at their fixed offsets
   * (base64), in both layouts.
   * @param bytes
   * @param operatorCount
   */
  buildSharesFromBytes(
    bytes: string,
    operatorCount: number,
  ): { sharesPublicKeys: string[]; encryptedKeys: string[] } {
    // Validate the byte string format (0x-prefixed, even-length hex)
    const decoded = decodeSharesHex(bytes);

    // Validate the operator count (positive safe integer)
    if (!Number.isSafeInteger(operatorCount) || operatorCount <= 0) {
      throw new SSVKeysException('Invalid operator count');
    }

    const parsed = parseSharesData(decoded, operatorCount);
    return {
      sharesPublicKeys: parsed.sharePublicKeys.map((key) => bytesToHex(key)),
      encryptedKeys: parsed.encryptedKeys.map((ciphertext) =>
        Buffer.from(ciphertext).toString('base64'),
      ),
    };
  }

  /**
   * Updates the current instance with partial data and payload, and validates.
   */
  update(data: IKeySharesPartialData): void {
    this.data.update(data);
    this.validate();
  }

  /**
   * Validate everything
   */
  validate(): void {
    validateSync(this);
  }

  /**
   * Stringify key shares to be ready for saving in file.
   *
   * A legacy or empty item keeps its unversioned shape. A PoP item is
   * serialized from its explicit schema fields only after a successful full
   * verification of the same contents (`createShares`, `fromJson`); it throws
   * when it was never verified or changed since.
   */
  toJson(): string {
    if (isPoPKeySharesItem(this)) {
      return JSON.stringify(verifiedFileItem(this), null, 2);
    }
    return JSON.stringify(
      {
        data: this.data || null,
        payload: this.payload || null,
      },
      null,
      2,
    );
  }

  /**
   * Initialise from JSON or object data.
   */
  static async fromJson(content: string | unknown): Promise<KeySharesItem> {
    return readKeySharesItem(content);
  }
}

/** A PoP-layout item, or one recorded as verified PoP (whatever it holds now). */
export const isPoPKeySharesItem = (item: KeySharesItem): boolean =>
  itemLayout(item) === 'pop' || hasVerificationRecord(item);

/**
 * Item reader shared by `KeySharesItem.fromJson` (no file version) and
 * `KeyShares.fromJson` (`expected` from the file version). Not exported from
 * the package. A PoP-layout item must carry the complete registration envelope
 * (owner, nonce, chain ID and contract) and is fully verified against it; on
 * success the verified contents are
 * recorded for the synchronous serializers. Every other item keeps the
 * existing reader path. Structured input is copied before the first await,
 * so the returned item shares no mutable reference with it. Failures are
 * stored in `error`, as before.
 */
export const readKeySharesItem = async (
  content: string | unknown,
  expected?: { layout: Exclude<ItemLayout, 'unknown'>; version: string },
): Promise<KeySharesItem> => {
  const parsed = typeof content === 'string' ? JSON.parse(content) : content;
  const instance = new KeySharesItem();
  try {
    // One owned copy before any await: every later read, the verification
    // and the returned item use only it.
    const body = typeof content === 'string' ? parsed : ownedInput(parsed);
    instance.data.update(body.data);
    instance.payload.update(body.payload);
    instance.validate();
    const layout = itemLayout(instance);
    if (
      expected &&
      (expected.layout === 'pop' ? layout !== 'pop' : layout === 'pop')
    ) {
      throw new KeySharesFileError(
        `The keyshares item layout (${layout}) does not match the file version ${expected.version}, which holds ${expected.layout === 'pop' ? 'PoP' : 'legacy'} layout items`,
      );
    }
    if (layout === 'pop') {
      // Snapshot before the first await; verify; then record.
      const { snapshot, fileItem } = preparePoPItem(instance);
      await verifySharePoP(snapshot.sharesData, snapshot.context);
      recordVerifiedItem(instance, fileItem);
    } else {
      // Custom validation: verify signature
      await instance.validateSingleShares(instance.payload.sharesData, {
        ownerAddress: instance.data.ownerAddress as string,
        ownerNonce: instance.data.ownerNonce as number,
        publicKey: instance.data.publicKey as string,
      });
    }
  } catch (e: any) {
    instance.error = e;
  }
  return instance;
};

export type IKeySharesItem = InstanceType<typeof KeySharesItem>;
