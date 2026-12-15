import { IKeySharesFromSignatureData, SharesPoPContext } from './KeyShares/KeySharesItem';
import { SharePoPStep } from './share-pop/errors';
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
/**
 * Post-registration validation of one payload. The legacy layout keeps its
 * existing checks and result. The PoP layout gets the full ordered check
 * against the context `popContext` returns (called only for PoP shares, so
 * the legacy layout never depends on it); a failure adds the failed step and,
 * where one applies, the operator ID. Not exported from the package.
 */
export declare const validateRegisteredShares: ({ shares, operatorsCount, validatorPublicKey, isAccountExists, ownerAddress, ownerNonce, blockNumber, }: Omit<ISharesValidation, "pop">, popContext: () => SharesPoPContext) => Promise<{
    operatorId?: bigint | undefined;
    failedStep?: SharePoPStep | undefined;
    isValid: boolean;
    isSharesValid: boolean;
    sharesPublicKeys: string[] | undefined;
    encryptedKeys: string[] | undefined;
    memo: {
        message: string;
        error: string;
        data: string;
        blockNumber: number;
    }[];
}>;
/**
 * SSVKeys class provides high-level methods to work with keys:
 *  - getting private key from keystore file using password
 *  - validating registered shares
 * Shares are created with `createShares` (PoP layout only).
 */
export declare class SSVKeys {
    /**
     * Extract private key from keystore data using keystore password.
     * Generally can be used in browsers when the keystore data has been provided by browser.
     * @param data
     * @param password
     */
    extractKeys(data: string, password: string): Promise<ExtractedKeys>;
    validateSharesPostRegistration(args: ISharesValidation): Promise<{
        operatorId?: bigint | undefined;
        failedStep?: SharePoPStep | undefined;
        isValid: boolean;
        isSharesValid: boolean;
        sharesPublicKeys: string[] | undefined;
        encryptedKeys: string[] | undefined;
        memo: {
            message: string;
            error: string;
            data: string;
            blockNumber: number;
        }[];
    }>;
}
export {};
