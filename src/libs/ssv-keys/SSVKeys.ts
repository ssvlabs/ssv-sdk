import bls, { ensureBls } from '@/libs/ssv-keys/BLS';
import EthereumKeyStore from '@/libs/ssv-keys/EthereumKeyStore/EthereumKeyStore';
import {
  KeySharesItem,
  resolvePoPSelection,
  verifyPoPShares,
  type IKeySharesFromSignatureData,
  type SharesPoPContext,
} from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import { decodeSharesHex, parseSharesData } from './share-pop/codec';
import {
  SharePoPVerificationError,
  type SharePoPStep,
} from './share-pop/errors';
import { ownedInput } from './share-pop/file';

export interface ExtractedKeys {
  privateKey: string;
  publicKey: string;
}

interface ISharesValidation {
  shares: string;
  operatorsCount: number;
  validatorPublicKey: string;
  isAccountExists: boolean;
  ownerAddress: string;
  ownerNonce: number;
  blockNumber: number;
  /**
   * Required to verify PoP layout shares, ignored for the legacy layout:
   * operator IDs in payload order (as many as `operatorsCount`) and the
   * network name.
   */
  pop?: IKeySharesFromSignatureData['pop'];
}

const isPoPLayout = (shares: string, operatorsCount: number): boolean => {
  try {
    return (
      parseSharesData(decodeSharesHex(shares), operatorsCount).layout === 'pop'
    );
  } catch {
    return false;
  }
};

/**
 * Post-registration validation of one payload. The legacy layout keeps its
 * existing checks and result. The PoP layout gets the full ordered check
 * against the context `popContext` returns (called only for PoP shares, so
 * the legacy layout never depends on it); a failure adds the failed step and,
 * where one applies, the operator ID. Not exported from the package.
 */
export const validateRegisteredShares = async (
  {
    shares,
    operatorsCount,
    validatorPublicKey,
    isAccountExists,
    ownerAddress,
    ownerNonce,
    blockNumber,
  }: Omit<ISharesValidation, 'pop'>,
  popContext: () => SharesPoPContext,
) => {
  const keySharesItem = new KeySharesItem();
  let restoredSharesPublicKeys;
  let restoredSharesEncryptedKeys;
  let sharesError = '';
  let sharesErrorMessage = '';
  let signatureError = '';
  let signatureErrorMessage = '';
  let errorMessage = '';
  let failedStep: SharePoPStep | undefined;
  let operatorId: bigint | undefined;

  try {
    const restoredShares = keySharesItem.buildSharesFromBytes(
      shares,
      operatorsCount,
    );
    const { sharesPublicKeys, encryptedKeys } = restoredShares;
    restoredSharesPublicKeys = sharesPublicKeys;
    restoredSharesEncryptedKeys = encryptedKeys;
  } catch (e: any) {
    sharesError = e.stack || e.trace || e;
    sharesErrorMessage = e.message;
    errorMessage = 'Can not extract shares from bytes';
  }

  if (!sharesError && !errorMessage) {
    const signatureData = {
      ownerNonce,
      publicKey: validatorPublicKey,
      ownerAddress,
    };
    const pop = isPoPLayout(shares, operatorsCount);
    try {
      if (pop) {
        const context = popContext();
        if (context.operatorIds.length !== operatorsCount) {
          throw new SharePoPVerificationError(
            'context',
            `operatorsCount ${operatorsCount} does not match the ${context.operatorIds.length} operator IDs of the pop context`,
          );
        }
        await verifyPoPShares(shares, signatureData, context);
      } else {
        await keySharesItem.validateSingleShares(shares, signatureData);
      }
    } catch (e: any) {
      signatureError = e.stack || e.trace || e;
      signatureErrorMessage = e.message;
      if (pop) {
        failedStep =
          e instanceof SharePoPVerificationError ? e.failedStep : 'context';
        operatorId =
          e instanceof SharePoPVerificationError ? e.operatorId : undefined;
      }
      errorMessage = 'Failed to validate single shares';
      if (isAccountExists) {
        errorMessage += `. Account exist for owner address: ${ownerAddress}`;
      } else {
        errorMessage += `. Account is not synced for owner address: ${ownerAddress}`;
      }
      if (ownerNonce) {
        errorMessage += `. Used nonce: ${ownerNonce}`;
      }
      errorMessage += `. Signature Data: ${JSON.stringify(signatureData)}`;
    }
  }

  return {
    isValid: !sharesError && !signatureError && !errorMessage,
    isSharesValid: !sharesError,
    sharesPublicKeys: restoredSharesPublicKeys,
    encryptedKeys: restoredSharesEncryptedKeys,
    memo:
      !!sharesError || !!signatureError
        ? [
            {
              message: errorMessage,
              error: sharesError || signatureError,
              data: `${sharesErrorMessage}${signatureErrorMessage ? '. ' + signatureErrorMessage : ''}`,
              blockNumber,
            },
          ]
        : [],
    // Present only on a PoP failure, so legacy results keep their shape.
    ...(failedStep === undefined
      ? {}
      : {
          failedStep: failedStep as SharePoPStep | undefined,
          ...(operatorId === undefined
            ? {}
            : { operatorId: operatorId as bigint | undefined }),
        }),
  };
};

/**
 * SSVKeys class provides high-level methods to work with keys:
 *  - getting private key from keystore file using password
 *  - validating registered shares
 * Shares are created with `createShares` (PoP layout only).
 */
export class SSVKeys {
  /**
   * Extract private key from keystore data using keystore password.
   * Generally can be used in browsers when the keystore data has been provided by browser.
   * @param data
   * @param password
   */
  async extractKeys(data: string, password: string): Promise<ExtractedKeys> {
    const privateKey = await new EthereumKeyStore(data).getPrivateKey(password);
    await ensureBls();
    return {
      privateKey: `0x${privateKey}`,
      publicKey: `0x${bls.deserializeHexStrToSecretKey(privateKey).getPublicKey().serializeToHexStr()}`,
    };
  }

  async validateSharesPostRegistration(args: ISharesValidation) {
    // One owned copy of the context before the first await.
    const pop = ownedInput(args.pop);
    return validateRegisteredShares(args, () => resolvePoPSelection(pop));
  }
}
