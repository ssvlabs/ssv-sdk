<p align="center">
  <img src="https://framerusercontent.com/assets/SxrtOSpELBgEtirWSlWPnBE0cd4.png" alt="SSV Network" width="300"/>
</p>

<h1 align="center">SSV SDK</h1>

<p align="center">
  <a href="https://codecov.io/gh/ssvlabs/ssv-sdk">
    <img src="https://codecov.io/gh/ssvlabs/ssv-sdk/graph/badge.svg?token=2j2HCF1fSb" alt="codecov"/>
  </a>
</p>

> **⚠️ Development Notice**: This SDK is currently under active development and testing. It is not recommended for production use at this time. For updates and documentation, please refer to our [official documentation](https://docs.ssv.network).

> **Pre-release `2.0.0-hoodi.0`: share proof of possession.** This version produces the share proof-of-possession (PoP) layout for `sharesData`, in which every share carries a proof signed by its share key. SSV nodes reject this layout before the network's fork, so for nodes before the fork use version `1.1.1`, which produces the previous layout. This pre-release supports Hoodi and Hoodi stage only; mainnet share creation and registration are refused with a message that names `1.1.1`. It is published under the npm tag `hoodi` and is installed on purpose:
>
> ```bash
> npm i @ssv-labs/ssv-sdk@hoodi
> ```
>
> A plain install and every version range keep resolving to `1.1.1`.
>
> The calls that built the previous layout are removed: `SSVKeys.createThreshold`, `SSVKeys.encryptShares`, `SSVKeys.buildShares`, `SSVKeys.getThreshold` and `KeySharesItem.buildPayload`. Use `createShares` in their place (see [Create shares](#create-shares)).

## Overview

The SSV SDK is a TypeScript library for interacting with the SSV network, enabling distributed validator operations on Ethereum.

## Core Modules

The SDK consists of five main modules:

- **Clusters**: Manage validator clusters, handle deposits, and register validators
- **DAO**: Manage DAO-related actions and values
- **Operators**: Interact with network operators and manage operator relationships
- **API**: Access network data, query states, and retrieve operational information
- **Utils**: Helper functions for keyshare validation, share generation, and other utilities

## Installation

The commands below install the current release (`1.1.1`). For the Hoodi pre-release with share proofs of possession, install the `hoodi` tag instead, for example `npm i @ssv-labs/ssv-sdk@hoodi`.

```bash
# Using npm
npm i @ssv-labs/ssv-sdk

# Using yarn
yarn add @ssv-labs/ssv-sdk

# Using pnpm
pnpm install @ssv-labs/ssv-sdk
```

## Quick Start

### Initialize the SDK

```typescript
import { SSVSDK, chains } from '@ssv-labs/ssv-sdk';
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const chain = chains.mainnet; // or chains.hoodi
const transport = http();

const publicClient = createPublicClient({
  chain,
  transport,
});

const account = privateKeyToAccount('0x...');
const walletClient = createWalletClient({
  account,
  chain,
  transport,
});

const sdk = new SSVSDK({
  publicClient,
  walletClient,
  extendedConfig: {
    beacon: {
      // Optional — only needed for the beacon validator methods below.
      endpoint: 'https://your-beacon-node.example',
    },
  },
});
```

### API Examples

```typescript
// Query operators
const { operators } = await sdk.api.getOperators({
  operatorIds: ['220', '221', '223', '224'],
});

// Get owner nonce
const { nonce } = await sdk.api.getOwnerNonce({
  owner: 'your_wallet_address',
});

// Export SDK-generated payloads into a webapp-ready keyshares JSON file (Node.js only)
await sdk.utils.writeKeysharesFile({
  path: './keyshares-webapp.json',
  shares,
  ownerAddress: 'your_wallet_address',
  nonce,
});

// Read normalized beacon validator state
const validator = await sdk.api.getBeaconValidatorState({
  validatorId: '0xvalidator_public_key',
});

// Wait for a validator to become active
await sdk.api.waitForBeaconValidatorActivation({
  validatorId: '0xvalidator_public_key',
  pollIntervalMs: 12_000,
  timeoutMs: 30 * 60 * 1000,
  // failOnNotFound: true,     // fail fast instead of treating "not found" as "not yet active"
  // requestTimeoutMs: 10_000, // per-attempt timeout, independent of pollIntervalMs (defaults to 10s)
});
```

### API Compatibility Notes

`getClusterSnapshot` is the canonical cluster snapshot API.

Snapshot-aware SDK read methods return the queried data together with the subgraph snapshot block number, for example:

- `sdk.api.getOwnerNonce(...) -> { blockNumber, nonce }`
- `sdk.api.getOperators(...) -> { blockNumber, operators }`
- `sdk.api.getClusterSnapshot(...) -> { blockNumber, cluster }`

| SDK version | Method name                          |
| ----------- | ------------------------------------ |
| `0.1.x`     | `sdk.api.getClusterSnapshot({ id })` |
| `1.x`       | `sdk.api.getClusterSnapshot({ id })` |

`sdk.api.toSolidityCluster` is no longer part of the public subgraph API. The internal utility `toSolidityCluster(...)` in `utils/cluster` still exists for converting cluster data into the Solidity struct shape used by contract calls.

`sdk.utils.writeKeysharesFile(...)` is a Node.js utility and relies on filesystem access.

Beacon validator helpers require `extendedConfig.beacon.endpoint` to be configured; the SDK works normally without it otherwise. `sdk.api.getBeaconValidatorState(...)` and `sdk.api.getBeaconValidatorStates(...)` return normalized beacon validator data, and `sdk.api.waitForBeaconValidatorActivation(...)` polls until a validator becomes active — its `requestTimeoutMs` option (default `10_000`) bounds each individual poll attempt independently of `pollIntervalMs`, and `failOnNotFound` (default `false`) controls whether a not-yet-visible validator fails fast or keeps polling. Failures surface as `BeaconHttpError` (carries the HTTP `status`; retried automatically for `408`/`429`/`5xx`, thrown immediately for other statuses) or `BeaconValidationError` (a malformed or unexpected response; always thrown immediately, never retried). `sdk.api.getBeaconValidator(...)` and `sdk.api.getBeaconValidators(...)` are lower-level reads that only validate the response envelope, not each validator's field-level shape — prefer the `...State`/`...States` variants unless you specifically need the raw shape. `sdk.api.getBeaconValidatorLifecycleStage(...)` derives a simplified lifecycle stage (`pending`/`active`/`exited`/`withdrawal_ready`/`withdrawn`) from a normalized status.

### Cluster Management

```typescript
import { parseEther } from 'viem';

// Deposit to cluster
await sdk.clusters.deposit({
  id: 'your_cluster_id',
  amount: parseEther('30'),
});
```

> Note: The current `sdk.clusters.deposit` path is payable and does not perform ERC-20 allowance checks or `approve` calls.

### Create shares

In `2.0.0-hoodi.0`, shares are created in the PoP layout only, for Hoodi (`'hoodi'`) or Hoodi stage (`'hoodi-stage'`). `createShares` splits the validator key, encrypts each share for its operator, signs the registration and every share proof, verifies the result and returns a `KeySharesItem`:

```typescript
import { createShares } from '@ssv-labs/ssv-sdk/keys';

const item = await createShares({
  validatorSecretKey: '0x...', // the validator's BLS secret key
  operators: [
    { id: 220, operatorKey: '...' }, // base64 operator public key, as registered
    // ... 4, 7, 10 or 13 operators, in any order
  ],
  ownerAddress: 'your_wallet_address', // the account that registers the validator
  nonce, // the owner's current registration nonce
  network: 'hoodi',
});

// item.payload: { publicKey, operatorIds, sharesData }, operator IDs ascending
// item.data: also records ownerAddress, ownerNonce, chainId and contractAddress
```

`sdk.utils.generateKeyShares` keeps its arguments and creates the same layout from keystores, for the network of the SDK instance. Each returned payload also carries `registration` with the owner, nonce, chain ID and contract it was signed for:

```typescript
const shares = await sdk.utils.generateKeyShares({
  keystore, // one keystore JSON string, or an array of them
  keystorePassword,
  operatorKeys, // base64 operator public keys
  operatorIds, // in the same order as operatorKeys
  ownerAddress: 'your_wallet_address',
  nonce, // keystore i is signed for nonce + i
});
```

Shares are signed for one owner, one nonce and one network, so register them from that owner, in nonce order, on that network. Registration checks every batch before sending it and refuses keyshares in the previous layout; use `1.1.1` to register those. Per transaction, a batch holds at most 65, 40, 28 or 20 validators for 4, 7, 10 or 13 operators.

Register the item returned by `createShares`, or the payloads returned by `generateKeyShares`, not `item.payload` on its own. A payload without the owner, nonce and network it was signed for gets layout checks only: its proofs are not verified before it is sent.

#### Migrating from 1.x

| Removed in 2.0.0                                                          | Use instead                                               |
| ------------------------------------------------------------------------- | --------------------------------------------------------- |
| `SSVKeys.createThreshold`, `SSVKeys.encryptShares`, `SSVKeys.buildShares` | `createShares` from `@ssv-labs/ssv-sdk/keys`              |
| `SSVKeys.getThreshold`                                                    | none: share secrets are never returned or stored          |
| `KeySharesItem.buildPayload`                                              | `createShares`, which returns the complete signed payload |

Keyshares files are written as `v2.0.0`; files at `v1.1.0` and `v1.2.0` stay readable. `KeySharesItem.validateSingleShares` and `SSVKeys.validateSharesPostRegistration` take an optional `pop: { operatorIds, network }` context, which PoP shares need.

### Register Validators

To register validators, you'll need to:

1. Create shares from your keyshares JSON file
2. Register the validator using the created shares

```typescript
import { parseEther } from 'viem';

// Your keyshares JSON file containing the validator's data
import keyshares from 'path/to/keyshares.json';

// First, validate and create shares from your keyshares
try {
  const result = await sdk.utils.validateSharesPreRegistration({
    operatorIds: ['220', '221', '223', '224'],
    keyshares,
  });

  // Register validators using the clusters API
  const receipt = await sdk.clusters
    .registerValidators({
      args: {
        keyshares: result.available,
        depositAmount: parseEther('2'),
      },
    })
    .then((tx) => tx.wait());
} catch (e) {
  // something went wrong
}
```

## Documentation

For detailed documentation and examples, visit our [official documentation](https://docs.ssv.network).
