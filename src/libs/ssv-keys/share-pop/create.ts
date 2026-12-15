import { pem as pemCodec } from 'node-forge';
import { bytesToHex, getAddress, hexToBytes, isAddress } from 'viem';

import bls, { ensureBls } from '../BLS';
import Encryption from '../Encryption/Encryption';
import { pemToPublicKey } from '../Encryption/utils';
import { SSVKeysException } from '../exceptions/base';
import { buildSignature } from '../helpers/web3.helper';
import { KeySharesItem } from '../KeyShares/KeySharesItem';
import { Threshold } from '../Threshold';
import { OperatorPublicKeyValidator } from '../validators';
import { encodeSharesData } from './codec';
import { recordCreatedItem } from './file';
import { ENCRYPTED_KEY_LENGTH, SUPPORTED_OPERATOR_COUNTS } from './constants';
import { normalizeRegistration } from './context';
import { registrationSignatureData, sharePoPMessage } from './message';
import {
  resolveShareNetworkByName,
  type ShareCreationNetworkName,
  type ShareNetwork,
} from './networks';
import { verifySharePoP } from './verify';

export interface CreateSharesOperator {
  /** Positive safe integer (the payload carries IDs as numbers). */
  id: number | bigint;
  /** Base64 of the operator's RSA public key PEM, as registered. */
  operatorKey: string;
}

export interface CreateSharesArgs {
  /** 0x-prefixed 32-byte BLS secret key of the validator. */
  validatorSecretKey: string;
  /** Any order; the payload uses ascending operator IDs. */
  operators: ReadonlyArray<CreateSharesOperator>;
  /** The registering owner (for a Safe or wrapper, that contract). */
  ownerAddress: string;
  /** The owner's current registration nonce. */
  nonce: number;
  network: ShareCreationNetworkName;
}

/**
 * Share creation failed before a payload existed. The message names the step
 * and, where one applies, the operator; it never carries key material.
 */
export class ShareCreationError extends SSVKeysException {
  public step: string;
  public operatorId?: number;

  constructor(step: string, detail: string, operatorId?: number) {
    super(`Share creation failed at the ${step} step: ${detail}`);
    this.step = step;
    if (operatorId !== undefined) this.operatorId = operatorId;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const SECRET_KEY = /^0x[0-9a-fA-F]{64}$/;

const toSafeOperatorId = (value: unknown): number => {
  const asNumber =
    typeof value === 'bigint' &&
    value >= 1n &&
    value <= BigInt(Number.MAX_SAFE_INTEGER)
      ? Number(value)
      : value;
  if (
    typeof asNumber !== 'number' ||
    !Number.isSafeInteger(asNumber) ||
    asNumber < 1
  ) {
    throw new ShareCreationError(
      'operators',
      'every operator ID must be a positive safe integer',
    );
  }
  return asNumber;
};

interface CheckedOperator {
  id: number;
  operatorKey: string;
  pem: string;
  /** RSA modulus (hex) of the decoded key: the identity of its holder. */
  modulus: string;
}

const checkOperators = (operators: unknown): CheckedOperator[] => {
  if (!Array.isArray(operators)) {
    throw new ShareCreationError('operators', 'operators must be an array');
  }
  if (!SUPPORTED_OPERATOR_COUNTS.includes(operators.length)) {
    throw new ShareCreationError(
      'operators',
      `operator count ${operators.length} is not one of ${SUPPORTED_OPERATOR_COUNTS.join(', ')}`,
    );
  }
  const checked = operators.map((operator): CheckedOperator => {
    if (!isRecord(operator)) {
      throw new ShareCreationError('operators', 'an operator is not an object');
    }
    const id = toSafeOperatorId(operator.id);
    const key = operator.operatorKey;
    if (typeof key !== 'string' || key.length === 0) {
      throw new ShareCreationError(
        'operators',
        `operator ${id} has no operator key`,
        id,
      );
    }
    try {
      OperatorPublicKeyValidator(key);
    } catch {
      throw new ShareCreationError(
        'operators',
        `operator ${id} key is not a valid RSA public key`,
        id,
      );
    }
    const trimmed = key.trim();
    const pem = trimmed.startsWith('-----BEGIN')
      ? trimmed
      : Buffer.from(trimmed, 'base64').toString();
    // Encryption reads the first PEM block only, so a key must hold exactly
    // one: a second block would hide which key receives the share.
    let blocks: number;
    let modulus: string;
    try {
      blocks = pemCodec.decode(pem).length;
      modulus = pemToPublicKey(pem).n.toString(16);
    } catch {
      throw new ShareCreationError(
        'operators',
        `operator ${id} key is not a valid RSA public key`,
        id,
      );
    }
    if (blocks !== 1) {
      throw new ShareCreationError(
        'operators',
        `operator ${id} key holds ${blocks} PEM blocks, want exactly one`,
        id,
      );
    }
    return { id, operatorKey: key, pem, modulus };
  });
  checked.sort((a, b) => a.id - b.id);
  if (checked.some((o, i) => i > 0 && o.id === checked[i - 1].id)) {
    throw new ShareCreationError(
      'operators',
      'operator IDs contain a duplicate',
    );
  }
  // One share per key holder: the decoded keys are compared, since the same
  // key can be written in several encodings.
  const holders = new Map<string, number>();
  for (const { id, modulus } of checked) {
    const other = holders.get(modulus);
    if (other !== undefined) {
      throw new ShareCreationError(
        'operators',
        `operators ${other} and ${id} have the same operator key; every operator must have its own key`,
      );
    }
    holders.set(modulus, id);
  }
  return checked;
};

/**
 * Creation for an already selected table entry. Shared by `createShares`
 * (selection by name) and the SDK instance's `generateKeyShares` (selection
 * by chain ID and setter). Not exported from the package.
 *
 * Splits the key into fresh shares at the exact operator IDs, encrypts each
 * share for its operator, signs σ and every proof over the actual ciphertext
 * bytes, assembles the PoP layout and verifies it fully before returning.
 * Share secrets stay inside this call.
 */
export const createSharesFor = async (
  network: ShareNetwork,
  args: unknown,
): Promise<KeySharesItem> => {
  if (!isRecord(args)) {
    throw new ShareCreationError('arguments', 'expected one argument object');
  }
  const { validatorSecretKey, ownerAddress: owner, nonce } = args;
  if (typeof owner !== 'string' || !isAddress(owner)) {
    throw new ShareCreationError(
      'owner',
      'owner address is not a valid address',
    );
  }
  const ownerAddress = getAddress(owner);
  if (typeof nonce !== 'number' || !Number.isSafeInteger(nonce) || nonce < 0) {
    throw new ShareCreationError(
      'nonce',
      'owner nonce must be a nonnegative safe integer',
    );
  }
  const operators = checkOperators(args.operators);
  if (
    typeof validatorSecretKey !== 'string' ||
    !SECRET_KEY.test(validatorSecretKey)
  ) {
    throw new ShareCreationError(
      'secret key',
      'the validator secret key must be 0x-prefixed 32-byte hex',
    );
  }

  await ensureBls();
  const ids = operators.map((o) => o.id);

  let threshold: Awaited<ReturnType<Threshold['create']>>;
  try {
    threshold = await new Threshold().create(validatorSecretKey, ids);
  } catch {
    throw new ShareCreationError(
      'split',
      'the validator secret key could not be split (not a valid BLS secret key)',
    );
  }
  const validatorPublicKey = threshold.publicKey;

  const encryptedKeys = operators.map((operator, i) => {
    let ciphertext: Uint8Array;
    try {
      const [share] = new Encryption(
        [operator.pem],
        [threshold.shares[i]],
      ).encrypt();
      ciphertext = new Uint8Array(Buffer.from(share.privateKey, 'base64'));
    } catch {
      throw new ShareCreationError(
        'encryption',
        `the share for operator ${operator.id} could not be encrypted with its key`,
        operator.id,
      );
    }
    if (ciphertext.length !== ENCRYPTED_KEY_LENGTH) {
      throw new ShareCreationError(
        'encryption',
        `operator ${operator.id} ciphertext is ${ciphertext.length} bytes, want ${ENCRYPTED_KEY_LENGTH} (a 2048-bit RSA key)`,
        operator.id,
      );
    }
    return ciphertext;
  });

  const registration = normalizeRegistration({
    chainId: network.chainId,
    contractAddress: network.contractAddress,
    ownerAddress,
    ownerNonce: nonce,
    validatorPublicKey,
  });
  const sharePublicKeys = threshold.shares.map((share) =>
    hexToBytes(share.publicKey as `0x${string}`),
  );

  let signature: Uint8Array;
  let proofs: Uint8Array[];
  try {
    signature = hexToBytes(
      (await buildSignature(
        registrationSignatureData(ownerAddress, nonce),
        validatorSecretKey,
      )) as `0x${string}`,
    );
    proofs = threshold.shares.map((share, i) =>
      bls
        .deserializeHexStrToSecretKey(share.privateKey.replace(/^0x/, ''))
        .sign(
          sharePoPMessage(
            registration,
            sharePublicKeys[i],
            BigInt(ids[i]),
            encryptedKeys[i],
          ),
        )
        .serialize(),
    );
  } catch {
    throw new ShareCreationError('signing', 'signing failed');
  }

  const sharesData = encodeSharesData({
    signature,
    sharePublicKeys,
    encryptedKeys,
    proofs,
  });

  // Rejects with SharePoPVerificationError naming the failed stage.
  await verifySharePoP(sharesData, {
    chainId: network.chainId,
    contractAddress: network.contractAddress,
    ownerAddress,
    ownerNonce: nonce,
    validatorPublicKey,
    operatorIds: ids,
  });

  const item = new KeySharesItem();
  item.data.update({
    ownerAddress,
    ownerNonce: nonce,
    publicKey: validatorPublicKey,
    operators: operators.map(({ id, operatorKey }) => ({ id, operatorKey })),
    chainId: network.chainId,
    contractAddress: network.contractAddress,
  });
  item.payload.update({
    publicKey: validatorPublicKey,
    operatorIds: [...ids],
    sharesData: bytesToHex(sharesData),
  });
  // The item holds exactly the verified values; record them for the
  // synchronous serializers (any later change makes them throw).
  recordCreatedItem(item);
  return item;
};

/**
 * Create the shares of one validator key for a cluster, in the PoP layout, for
 * a named network: split, encrypt, sign, assemble and verify in one call. This
 * is the only code that signs share proofs. It returns a verified
 * `KeySharesItem`: `payload.{publicKey, operatorIds, sharesData}` and the
 * owner, nonce, chain ID and contract it was signed for in `data`. No share
 * secret leaves the call.
 */
export async function createShares(
  args: CreateSharesArgs,
): Promise<KeySharesItem> {
  // The network is selected before any secret is read.
  const network = resolveShareNetworkByName(
    isRecord(args) ? args.network : undefined,
  );
  return createSharesFor(network, args);
}
