import { SSVKeysException } from '../exceptions/base';
import { ISharesKeyPairs } from '../interfaces';
export declare class ThresholdInvalidOperatorsLengthError extends SSVKeysException {
    operators: number[];
    constructor(operators: number[], message: string);
}
export declare class ThresholdInvalidOperatorIdError extends SSVKeysException {
    operator: any;
    constructor(operator: any, message: string);
}
/**
 * Splits a validator secret key into shares for a list of operator IDs, each
 * evaluated at the exact ID. Every call works on its own state.
 */
declare class Threshold {
    static get DEFAULT_THRESHOLD_NUMBER(): number;
    /**
     * Receives list of operators IDs.
     *  len(operator IDs) := 3 * F + 1
     *
     * If F calculated from this formula is not integer number - it will raise exception.
     * Generate keys and return promise
     */
    create(privateKeyString: string, operatorIds: ReadonlyArray<number | bigint>): Promise<ISharesKeyPairs>;
}
export default Threshold;
