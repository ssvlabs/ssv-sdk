import { ConfigReturnType } from '../../../config/create';
import { KeySharesItem } from '../../ssv-keys/KeyShares/KeySharesItem';
import { IKeySharesPartialPayload } from '../../ssv-keys/interfaces';
import { Operator } from '../../../types/operator';
import { Address, Hash } from 'viem';
type ValidatedKeysharesArgs = {
    keyshares: string | object | IKeySharesPartialPayload[];
    operatorIds: string[];
    ownerAddress?: Address;
};
type NotRegistrableKeyshares = {
    item: KeySharesItem;
    reason: string;
};
export declare const validateSharesPreRegistration: (config: ConfigReturnType, args: ValidatedKeysharesArgs) => Promise<{
    available: KeySharesItem[];
    registered: KeySharesItem[];
    incorrect: KeySharesItem[];
    /** Structurally accepted bare PoP entries, also listed in `available`. */
    unverified: KeySharesItem[];
    notRegistrable: NotRegistrableKeyshares[];
}>;
type ValidatedKeysharesJSONArgs = {
    account: Address;
    operators: Pick<Operator, 'id' | 'publicKey'>[];
    keyshares: string | object;
};
export declare const validateKeysharesJSON: ({ account, operators, keyshares, }: ValidatedKeysharesJSONArgs) => Promise<KeySharesItem[]>;
/**
 * Reads the first ValidatorAdded event of a transaction receipt. A legacy
 * layout event keeps the parse-only result (`false` without an event). A PoP
 * layout event is verified with its owner, the instance's chain ID and SSV
 * contract and the owner nonce proven from the block's logs and the
 * subgraph; the result names `verified`, `invalid` or `unverifiable`.
 */
export declare const validateEvent: (config: ConfigReturnType, hash: Hash) => Promise<false | {
    sharesPublicKeys: string[];
    encryptedKeys: string[];
} | {
    status: "invalid";
    reason: string;
    failedStep: import('../../ssv-keys/share-pop').SharePoPStep;
    operatorId?: bigint;
    ownerNonce: number;
} | {
    status: "unverifiable";
    reason: string;
}>;
export {};
