import { getAddress, isAddress } from 'viem';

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

const entry = (network: ShareNetwork): ShareNetwork => Object.freeze(network);

export const SHARE_NETWORKS: readonly ShareNetwork[] = Object.freeze([
  entry({
    name: 'mainnet',
    chainId: 1,
    contractAddress: '0xDD9BC35aE942eF0cFa76930954a156B3fF30a4E1',
  }),
  entry({
    name: 'hoodi',
    chainId: 560048,
    contractAddress: '0x58410Bef803ECd7E63B23664C586A6DB72DAf59c',
  }),
  entry({
    name: 'hoodi-stage',
    chainId: 560048,
    contractAddress: '0xc07B3E9671f884FDa67E1e7D43d952E0e1369fd8',
  }),
]);

export const SHARE_CREATION_NETWORKS: readonly ShareCreationNetworkName[] =
  Object.freeze(['hoodi', 'hoodi-stage'] as const);

/** The requested network is not one share proofs can be created for. */
export class ShareNetworkError extends SSVKeysException {}

const SUPPORTED = SHARE_CREATION_NETWORKS.map((name) => {
  const n = SHARE_NETWORKS.find((network) => network.name === name)!;
  return `${n.name} (chain ${n.chainId}, contract ${n.contractAddress})`;
}).join(', ');

const allowedForCreation = (network: ShareNetwork): ShareNetwork => {
  if (!(SHARE_CREATION_NETWORKS as readonly string[]).includes(network.name)) {
    throw new ShareNetworkError(
      `The ${network.name} network is not supported for share creation or registration in this pre-release (2.0.0-hoodi); use @ssv-labs/ssv-sdk 1.1.0 for ${network.name}`,
    );
  }
  return network;
};

const describeName = (value: unknown): string =>
  typeof value === 'string' && value.length <= 32
    ? JSON.stringify(value)
    : `of type ${value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value}`;

/** `createShares` and direct verification select the entry by its exact name. */
export const resolveShareNetworkByName = (name: unknown): ShareNetwork => {
  const found =
    typeof name === 'string'
      ? SHARE_NETWORKS.find((network) => network.name === name)
      : undefined;
  if (!found) {
    throw new ShareNetworkError(
      `Unsupported network ${describeName(name)}: share creation takes one of the network names ${SHARE_CREATION_NETWORKS.join(', ')}`,
    );
  }
  return allowedForCreation(found);
};

/**
 * An SSVSDK instance selects the entry by its chain ID and the contract it
 * sends registrations to, together. The address is compared by byte value.
 */
export const resolveShareNetworkByInstance = (
  chainId: unknown,
  contractAddress: unknown,
): ShareNetwork => {
  if (
    typeof chainId !== 'number' ||
    !Number.isSafeInteger(chainId) ||
    typeof contractAddress !== 'string' ||
    !isAddress(contractAddress, { strict: false })
  ) {
    throw new ShareNetworkError(
      `Unsupported network: the instance chain ID and SSV contract do not select a share network; supported: ${SUPPORTED}`,
    );
  }
  const wanted = contractAddress.toLowerCase();
  const found = SHARE_NETWORKS.find(
    (network) =>
      network.chainId === chainId &&
      network.contractAddress.toLowerCase() === wanted,
  );
  if (!found) {
    throw new ShareNetworkError(
      `Unsupported network: chain ${chainId} with SSV contract ${getAddress(contractAddress)} is not a share network; supported: ${SUPPORTED}`,
    );
  }
  return allowedForCreation(found);
};
