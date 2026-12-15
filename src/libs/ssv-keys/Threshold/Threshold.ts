import bls, { ensureBls } from '@/libs/ssv-keys/BLS';
import { SSVKeysException } from '@/libs/ssv-keys/exceptions/base';
import { PrivateKeyFormatError } from '@/libs/ssv-keys/exceptions/keystore';
import type { ISharesKeyPairs } from '@/libs/ssv-keys/interfaces';
import { isOperatorsLengthValid } from '@/libs/ssv-keys/validators';
import type { PublicKeyType, SecretKeyType } from 'bls-eth-wasm';

export class ThresholdInvalidOperatorsLengthError extends SSVKeysException {
  public operators: number[];

  constructor(operators: number[], message: string) {
    super(message);
    this.operators = operators;
  }
}

export class ThresholdInvalidOperatorIdError extends SSVKeysException {
  public operator: any;

  constructor(operator: any, message: string) {
    super(message);
    this.operator = operator;
  }
}

/**
 * Splits a validator secret key into shares for a list of operator IDs, each
 * evaluated at the exact ID. Every call works on its own state.
 */
class Threshold {
  static get DEFAULT_THRESHOLD_NUMBER(): number {
    return 3;
  }

  /**
   * Receives list of operators IDs.
   *  len(operator IDs) := 3 * F + 1
   *
   * If F calculated from this formula is not integer number - it will raise exception.
   * Generate keys and return promise
   */
  async create(
    privateKeyString: string,
    operatorIds: ReadonlyArray<number | bigint>,
  ): Promise<ISharesKeyPairs> {
    if (
      typeof privateKeyString !== 'string' ||
      !privateKeyString.startsWith('0x')
    ) {
      // The key itself is never attached to the error.
      throw new PrivateKeyFormatError(
        undefined,
        'The private key must be provided in the 0x format.',
      );
    }
    // Validation: integer IDs, kept exact (no 32-bit truncation).
    operatorIds.forEach((operatorId) => {
      const valid =
        typeof operatorId === 'bigint'
          ? operatorId > 0n
          : Number.isSafeInteger(operatorId) && operatorId > 0;
      if (!valid) {
        throw new ThresholdInvalidOperatorIdError(
          operatorId,
          `Operator must be integer. Got: ${operatorId}`,
        );
      }
    });

    if (!isOperatorsLengthValid(operatorIds.length)) {
      throw new ThresholdInvalidOperatorsLengthError(
        operatorIds.map((id) => Number(id)),
        'Invalid operators amount. Enter an 3f+1 compatible amount of operator ids.',
      );
    }

    await ensureBls();

    const msk: SecretKeyType[] = [];
    const mpk: PublicKeyType[] = [];

    // Master key Polynomial
    const privateKey = bls.deserializeHexStrToSecretKey(
      privateKeyString.replace('0x', ''),
    );
    const publicKey = privateKey.getPublicKey();

    msk.push(privateKey);
    mpk.push(publicKey);

    const F = (operatorIds.length - 1) / 3;
    // Construct poly
    for (let i = 1; i < operatorIds.length - F; i += 1) {
      const sk: SecretKeyType = new bls.SecretKey();
      sk.setByCSPRNG();
      msk.push(sk);
      const pk = sk.getPublicKey();
      mpk.push(pk);
    }

    // Evaluate shares at the exact operator IDs (0 is the master key)
    const shares = operatorIds.map((operatorId) => {
      const id = new bls.Id();
      id.setStr(BigInt(operatorId).toString(10));
      const shareSecretKey = new bls.SecretKey();
      shareSecretKey.share(msk, id);

      const sharePublicKey = new bls.PublicKey();
      sharePublicKey.share(mpk, id);

      return {
        privateKey: `0x${shareSecretKey.serializeToHexStr()}`,
        publicKey: `0x${sharePublicKey.serializeToHexStr()}`,
        id,
      };
    });

    return {
      privateKey: `0x${privateKey.serializeToHexStr()}`,
      publicKey: `0x${publicKey.serializeToHexStr()}`,
      shares,
    };
  }
}

export default Threshold;
