import { bytesToHex } from 'viem';

import bls, { ensureBls } from '../BLS';
import { SSVKeysException } from '../exceptions/base';
import { validateSignature } from '../helpers/web3.helper';
import {
  decodeSharesHex,
  ownedBytes,
  parseSharesData,
  type ParsedSharesData,
} from './codec';
import { PUBLIC_KEY_LENGTH, SIGNATURE_LENGTH } from './constants';
import {
  normalizeOperatorIds,
  normalizeRegistration,
  type SharePoPContextInput,
  type SharePoPRegistration,
} from './context';
import { SharePoPVerificationError, type SharePoPStep } from './errors';
import { registrationSignatureData, sharePoPMessage } from './message';

/** The five checks, in the order they run (as in the node handler). */
export const SHARE_POP_STEPS: readonly SharePoPStep[] = [
  'length',
  'encoding',
  'signature',
  'reconstruction',
  'proof',
];

export interface SharePoPVerified {
  layout: 'pop';
  /** Every stage that ran and passed. */
  steps: readonly SharePoPStep[];
  operatorIds: readonly bigint[];
  registration: SharePoPRegistration;
  parsed: ParsedSharesData;
}

const assertReady = (): void => {
  if (typeof bls.deserializeHexStrToPublicKey !== 'function') {
    throw new SSVKeysException('BLS library is not initialized');
  }
};

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i]);

type Point = {
  deserialize(b: Uint8Array): void;
  serialize(): Uint8Array;
  isZero(): boolean;
  isValidOrder(): boolean;
};

/** Canonical compressed point, not the identity, in the prime-order subgroup. */
const pointProblem = (
  bytes: Uint8Array,
  width: number,
  make: () => Point,
): string | undefined => {
  if (bytes.length !== width) return `length ${bytes.length}, want ${width}`;
  const point = make();
  try {
    point.deserialize(bytes.slice());
  } catch {
    return 'not a valid compressed point';
  }
  if (point.isZero()) return 'identity point';
  // Checked explicitly so the verdict does not depend on the library's
  // deserialization-time order setting.
  if (!point.isValidOrder()) return 'not in the prime-order subgroup';
  if (!sameBytes(point.serialize(), bytes)) return 'non-canonical encoding';
  return undefined;
};

const g1Problem = (bytes: Uint8Array) =>
  pointProblem(bytes, PUBLIC_KEY_LENGTH, () => new bls.PublicKey());
const g2Problem = (bytes: Uint8Array) =>
  pointProblem(bytes, SIGNATURE_LENGTH, () => new bls.Signature());

/**
 * Step 2 (node `CheckEncodings`): PK, every PK_i in order, σ, every π_i in
 * order. The first bad element is reported.
 */
export const checkEncodings = (
  validatorPublicKey: Uint8Array,
  parsed: ParsedSharesData,
  operatorIds: readonly bigint[],
): void => {
  assertReady();
  const fail = (detail: string, i?: number) =>
    new SharePoPVerificationError(
      'encoding',
      detail,
      i === undefined ? {} : { operatorId: operatorIds[i], shareIndex: i },
    );
  let problem = g1Problem(validatorPublicKey);
  if (problem) throw fail(`validator public key: ${problem}`);
  parsed.sharePublicKeys.forEach((key, i) => {
    problem = g1Problem(key);
    if (problem) throw fail(`share public key: ${problem}`, i);
  });
  problem = g2Problem(parsed.signature);
  if (problem) throw fail(`registration signature: ${problem}`);
  parsed.proofs.forEach((proof, i) => {
    problem = g2Problem(proof);
    if (problem) throw fail(`proof: ${problem}`, i);
  });
};

/**
 * Step 3: σ by the validator key over `${EIP-55 owner}:${nonce mod 65,536}`,
 * through the same helper as the legacy layout.
 */
export const verifyRegistrationSignature = async (
  registration: SharePoPRegistration,
  signature: Uint8Array,
): Promise<void> => {
  try {
    await validateSignature(
      registrationSignatureData(
        registration.ownerAddress,
        registration.ownerNonce,
      ),
      bytesToHex(signature),
      bytesToHex(registration.validatorPublicKey),
    );
  } catch {
    throw new SharePoPVerificationError(
      'signature',
      `registration signature does not verify for owner ${registration.ownerAddress} and nonce ${registration.nonce} (logical ${registration.ownerNonce})`,
    );
  }
};

/**
 * Step 4 (node `ValidateSharePublicKeys`): the share keys are evaluations at
 * the operator IDs of one polynomial of degree exactly quorum - 1 whose value
 * at 0 is PK. The first quorum - 1 shares must not reconstruct PK; with each
 * later share they must.
 */
export const validateSharePublicKeys = (
  validatorPublicKey: Uint8Array,
  operatorIds: readonly bigint[],
  sharePublicKeys: readonly Uint8Array[],
): void => {
  assertReady();
  const fail = (detail: string, i?: number) =>
    new SharePoPVerificationError(
      'reconstruction',
      detail,
      i === undefined ? {} : { operatorId: operatorIds[i], shareIndex: i },
    );
  const n = operatorIds.length;
  if (n !== sharePublicKeys.length) {
    throw fail(
      `${n} operators but ${sharePublicKeys.length} share public keys`,
    );
  }
  if (n < 4 || (n - 1) % 3 !== 0 || (n - 1) / 3 > 4) {
    throw fail(`invalid committee size ${n}`);
  }
  const quorum = 2 * ((n - 1) / 3) + 1;
  const baseSize = quorum - 1;

  const expected = new bls.PublicKey();
  const ids = operatorIds.map((id) => {
    const blsId = new bls.Id();
    blsId.setStr(id.toString(10));
    return blsId;
  });
  const keys = sharePublicKeys.map(() => new bls.PublicKey());
  try {
    expected.deserialize(validatorPublicKey.slice());
    sharePublicKeys.forEach((key, i) => keys[i].deserialize(key.slice()));
  } catch {
    throw fail('a public key does not deserialize');
  }

  const recover = (subset: number[]) => {
    const recovered = new bls.PublicKey();
    try {
      recovered.recover(
        subset.map((i) => keys[i]),
        subset.map((i) => ids[i]),
      );
    } catch {
      return undefined;
    }
    return recovered;
  };

  const base = Array.from({ length: baseSize }, (_, i) => i);
  const baseRecovered = recover(base);
  if (!baseRecovered) throw fail('public key recovery failed');
  if (baseRecovered.isEqual(expected)) {
    throw fail(
      `polynomial degree below ${baseSize}: the first ${baseSize} shares alone reconstruct the validator public key`,
    );
  }
  for (let j = baseSize; j < n; j += 1) {
    const recovered = recover([...base, j]);
    if (!recovered || !recovered.isEqual(expected)) {
      throw fail('validator public key not reconstructed with this share', j);
    }
  }
};

/** Step 5 (node `VerifyProofs`): Verify(PK_i, m_i, π_i) for every i, in order. */
export const verifyProofs = (
  registration: SharePoPRegistration,
  operatorIds: readonly bigint[],
  parsed: ParsedSharesData,
): void => {
  assertReady();
  if (parsed.layout !== 'pop') {
    throw new SharePoPVerificationError('proof', 'not the PoP layout');
  }
  const n = parsed.sharePublicKeys.length;
  if (
    operatorIds.length !== n ||
    parsed.proofs.length !== n ||
    parsed.encryptedKeys.length !== n
  ) {
    throw new SharePoPVerificationError(
      'proof',
      `${operatorIds.length} operators, ${n} keys, ${parsed.encryptedKeys.length} ciphertexts, ${parsed.proofs.length} proofs`,
    );
  }
  for (let i = 0; i < n; i += 1) {
    const details = { operatorId: operatorIds[i], shareIndex: i };
    const key = new bls.PublicKey();
    const proof = new bls.Signature();
    try {
      key.deserialize(parsed.sharePublicKeys[i].slice());
      proof.deserialize(parsed.proofs[i].slice());
    } catch {
      throw new SharePoPVerificationError(
        'proof',
        'proof or share key does not deserialize',
        details,
      );
    }
    const message = sharePoPMessage(
      registration,
      parsed.sharePublicKeys[i],
      operatorIds[i],
      parsed.encryptedKeys[i],
    );
    if (!key.verify(proof, message)) {
      throw new SharePoPVerificationError(
        'proof',
        'proof does not verify',
        details,
      );
    }
  }
};

/**
 * Full ordered verification of a PoP payload against its registration
 * context: length, encodings, σ, reconstruction, proofs. Inputs are copied
 * before the first await, so later caller mutation cannot change the verdict.
 * Resolves only when every stage passed; rejects with a
 * `SharePoPVerificationError` naming the first failed stage.
 */
export async function verifySharePoP(
  sharesData: string | Uint8Array,
  context: SharePoPContextInput,
): Promise<SharePoPVerified> {
  const registration = normalizeRegistration(context);
  const operatorIds = normalizeOperatorIds(context.operatorIds);
  let bytes: Uint8Array;
  if (sharesData instanceof Uint8Array) {
    bytes = ownedBytes(sharesData);
  } else {
    try {
      bytes = decodeSharesHex(sharesData);
    } catch {
      throw new SharePoPVerificationError(
        'length',
        'sharesData is not 0x-prefixed hex bytes',
      );
    }
  }

  await ensureBls();

  const n = operatorIds.length;
  const expectedLength = 96 + 400 * n;
  let parsed: ParsedSharesData | undefined;
  try {
    parsed = parseSharesData(bytes, n);
  } catch {
    parsed = undefined;
  }
  if (!parsed || parsed.layout !== 'pop') {
    const legacy = parsed?.layout === 'legacy' ? ' (legacy layout)' : '';
    throw new SharePoPVerificationError(
      'length',
      `expected ${expectedLength} bytes (PoP layout) for ${n} operators, got ${bytes.length}${legacy}`,
      { expectedLength, actualLength: bytes.length },
    );
  }

  checkEncodings(registration.validatorPublicKey, parsed, operatorIds);
  await verifyRegistrationSignature(registration, parsed.signature);
  validateSharePublicKeys(
    registration.validatorPublicKey,
    operatorIds,
    parsed.sharePublicKeys,
  );
  verifyProofs(registration, operatorIds, parsed);

  return {
    layout: 'pop',
    steps: SHARE_POP_STEPS,
    operatorIds,
    registration,
    parsed,
  };
}
