import { ConfigReturnType } from '../../../config/create';
import { KeySharesPayload } from '../../ssv-keys/KeyShares/KeySharesData/KeySharesPayload';
type GenerateKeySharesArgs = {
    operatorKeys: string[];
    operatorIds: number[];
    keystore: string | string[];
    keystorePassword: string;
    ownerAddress: string;
    nonce: number;
};
/**
 * Decrypt each keystore and create its shares in the PoP layout, for the
 * network the instance registers on: its chain ID and setter contract must be
 * one entry of the share network table. Keystore `i` is signed for
 * `nonce + i`. Each returned payload carries the owner, nonce, chain ID and
 * contract it was signed for in `registration`. Any failure rejects the whole
 * call; no partial array is returned.
 */
export declare const generateKeyShares: (config: ConfigReturnType, args: GenerateKeySharesArgs) => Promise<KeySharesPayload[]>;
export {};
