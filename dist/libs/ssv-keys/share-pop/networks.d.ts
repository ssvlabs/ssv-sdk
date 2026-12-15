import { SSVKeysException } from '../exceptions/base';
/**
 * Closed table of the networks a share proof of possession can be bound to,
 * pinned to the node configuration
 * (`networkconfig/{mainnet,hoodi,hoodi-stage}.go`: Name, ChainID,
 * RegistryContractAddr). The caller's input only selects an entry; no chain ID
 * or contract address reaches a proof from anywhere else. Private to the SDK.
 */
export type ShareNetworkName = 'mainnet' | 'hoodi' | 'hoodi-stage';
/** Networks this pre-release (2.0.0-hoodi) creates and registers PoP for. */
export type ShareCreationNetworkName = 'hoodi' | 'hoodi-stage';
export interface ShareNetwork {
    readonly name: ShareNetworkName;
    readonly chainId: number;
    /** The SSVNetwork proxy (setter) registrations are sent to, EIP-55. */
    readonly contractAddress: `0x${string}`;
}
export declare const SHARE_NETWORKS: readonly ShareNetwork[];
export declare const SHARE_CREATION_NETWORKS: readonly ShareCreationNetworkName[];
/** The requested network is not one share proofs can be created for. */
export declare class ShareNetworkError extends SSVKeysException {
}
/** `createShares` and direct verification select the entry by its exact name. */
export declare const resolveShareNetworkByName: (name: unknown) => ShareNetwork;
/**
 * An SSVSDK instance selects the entry by its chain ID and the contract it
 * sends registrations to, together. The address is compared by byte value.
 */
export declare const resolveShareNetworkByInstance: (chainId: unknown, contractAddress: unknown) => ShareNetwork;
