import { IKeySharesData, IKeySharesPartialData } from '../../interfaces';
import { OperatorData } from './OperatorData';
export declare class KeySharesData implements IKeySharesData {
    ownerNonce?: number | null;
    ownerAddress?: string | null;
    publicKey?: string | null;
    operators?: OperatorData[] | null;
    /**
     * Registration domain of a PoP item: chain ID (positive safe integer)
     * and the SSVNetwork setter (EIP-55). Declared without an initializer so
     * that items without them (legacy files) keep their exact shape.
     */
    chainId?: number | null;
    contractAddress?: string | null;
    update(data: IKeySharesPartialData): void;
    /**
     * Do all possible validations.
     */
    validate(): Promise<any>;
    /**
     * Get the list of operators IDs.
     */
    get operatorIds(): number[];
    /**
     * Get the list of operators public keys.
     */
    get operatorPublicKeys(): string[];
}
