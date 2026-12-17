# Changelog

## [2.0.0-hoodi.1](https://github.com/ssvlabs/ssv-sdk/compare/v2.0.0-hoodi.0...v2.0.0-hoodi.1) (2026-12-17)


### Bug Fixes

* add homepage and issue links to the package metadata ([#147](https://github.com/ssvlabs/ssv-sdk/issues/147)) ([45d8073](https://github.com/ssvlabs/ssv-sdk/commit/45d80735bfd7ef3bce00622a69ac562e497a22b4))

## 2.0.0-hoodi.0 (2026-12-03)

This version produces the share proof-of-possession (PoP) layout for `sharesData`: every share carries a proof signed by its share key. SSV nodes reject this layout before the network's fork. For nodes before the fork, use `@ssv-labs/ssv-sdk` 1.1.1, which produces the previous layout. This pre-release supports Hoodi and Hoodi stage only. It is published under the npm tag `hoodi` and is installed on purpose with `npm i @ssv-labs/ssv-sdk@hoodi`; a plain install and every version range keep resolving to 1.1.1.

### Breaking Changes

- remove the calls that built the previous layout and use `createShares` in their place (or `sdk.utils.generateKeyShares` to create shares from keystores):
  - `SSVKeys.createThreshold`
  - `SSVKeys.encryptShares`
  - `SSVKeys.buildShares`
  - `SSVKeys.getThreshold`
  - `KeySharesItem.buildPayload`
- `sdk.utils.generateKeyShares` keeps its arguments and still returns an array of payloads, now built on `createShares` in the PoP layout. Each payload carries `registration` with the `ownerAddress`, `ownerNonce`, `chainId` and `contractAddress` it was signed for; keystore `i` is signed for `nonce + i`. The instance's chain ID and SSV contract must select Hoodi or Hoodi stage: mainnet is refused with a message that names 1.1.1. A keystore that fails fails the whole call, with no partial result
- `sdk.clusters.registerValidators` and `sdk.clusters.registerValidatorsRawData` verify each batch before sending or encoding it. Items and generated payloads are fully checked against the registering owner and the instance's network; payloads without registration metadata get layout, length and operator ID checks. Legacy, mixed and malformed layouts are refused, a legacy entry with a message that names 1.1.1, and nothing is sent when any entry fails
- per-transaction registration limits are 65, 40, 28 and 20 validators for 4, 7, 10 and 13 operators: `globals.FIXED_VALIDATORS_COUNT_PER_CLUSTER_SIZE` changes from 80 to 65 for 4 operators and from 30 to 28 for 10 operators
- keyshares files are written as `v2.0.0`, with the chain ID and contract in every item's `data`. `KeyShares.toJson` and `sdk.utils.writeKeysharesFile` output only verified PoP items and refuse legacy or mixed input; the writer leaves an existing file untouched when it refuses. `v1.1.0` and `v1.2.0` files stay readable
- `KeySharesItem.buildSharesFromBytes` accepts only the previous layout (`96 + 304n` bytes) and the PoP layout (`96 + 400n` bytes), and returns each 256-byte encrypted key from its fixed offset
- `sdk.clusters.validateSharesPostRegistration` adds `status` (`'verified'`, `'invalid'` or `'unverifiable'`) and `reason` when the block has PoP events, and its `ownerNonceAtBlock` type becomes `number | undefined`: it is `undefined` only when `status` is `'unverifiable'`. Results for blocks with only previous-layout events are unchanged

### Features

- add `createShares({ validatorSecretKey, operators, ownerAddress, nonce, network })` to `@ssv-labs/ssv-sdk/keys`, also exported from the package root. For `network` `'hoodi'` or `'hoodi-stage'` it splits, encrypts, signs and assembles the shares in one call, verifies the result before returning it, and returns a `KeySharesItem` with ascending operator IDs whose `data` records the owner, nonce, chain ID and contract
  - it refuses a list in which two operators have the same RSA key, in any encoding, and an operator key that holds more than one PEM block
- `sdk.utils.validateSharesPreRegistration` fully verifies PoP items and payloads that carry registration metadata, and adds `unverified` (PoP payloads without metadata, which get no inferred nonce) and `notRegistrable` (previous-layout keyshares, with a reason that names 1.1.1) to its result
- `KeySharesItem.validateSingleShares` and `SSVKeys.validateSharesPostRegistration` take an optional `pop: { operatorIds, network }` context, needed to verify PoP shares and ignored for the previous layout. The result of `SSVKeys.validateSharesPostRegistration` gains optional `failedStep` and `operatorId` for PoP failures
  - `KeySharesItem.validateSingleShares` rejects shares data whose length fits neither layout for 4, 7, 10 or 13 operators, so truncated or padded bytes no longer pass on the registration signature alone
- `sdk.clusters.validateSharesPostRegistration` runs every proof check on PoP events, with the owner nonce before the block taken from the subgraph and the block's logs; missing or inconsistent evidence gives `status: 'unverifiable'` rather than a verdict

### Fixes

- `sdk.utils.validateSharesPreRegistration` returns owned copies of directly supplied `KeySharesItem` inputs (same category and content, not the same object), so later changes by the caller cannot affect the result

### Tests

- add checks against reference byte vectors, and coverage for share creation, keyshares files, pre-registration, registration batches and event verification

### Docs

- describe the pre-release, the `hoodi` install tag and the move to `createShares` in `README.md`

## 1.1.1 (2026-12-14)

### Fixes

- point hoodi at its new SSV contracts: setter `0x80b1D93D1b27d0C2f6Bf11F8A29337537De575d2`, getter `0x1CF2b0faf2137CeEfC308D79b0f5ed5EF8025D64`
  - the new registry starts empty: operators, clusters and validators from the retired hoodi contracts do not carry over and must be registered again

### Chores

- update dependencies, including `lodash-es` to `^4.18.1` (GHSA-r5fr-rjxr-66jc, GHSA-f23m-r3pf-42rh)
- resolve existing lint errors and apply Prettier 3.8.1 formatting

## 1.1.0 (2026-08-10)

### Features

- add a beacon chain client, exposed on `sdk.api` and configured via `extendedConfig.beacon.endpoint`
- read validator state with `getBeaconValidator`, `getBeaconValidators`, `getBeaconValidatorState` and `getBeaconValidatorStates`
- wait for activation with `waitForBeaconValidatorActivation`, and classify status with `getBeaconValidatorLifecycleStage`
- report beacon failures as `BeaconHttpError` and `BeaconValidationError`, redacting credentials and query-string secrets from error messages

### Fixes

- reject incomplete prebuilt SDK configs instead of accepting a partially normalized object

### Tests

- add coverage for the beacon API, SDK initialization and the mock API

### Docs

- correct the `isConfig` comment to not overclaim nested validation

## 1.0.2 (2026-05-21)

### Features

- export SDK keyshares in webapp-ready file format
- return snapshot block numbers from SDK read methods

### Fixes

- normalize snapshot-aware subgraph responses, including `getClusterBalance`
- tighten snapshot and keyshares export helpers
- update internal SDK consumers for snapshot-aware read responses

### Refactors

- make `getClusterSnapshot` the canonical snapshot API
- return owner nonce as a number

### Tests

- add coverage for snapshot-aware subgraph read responses

### Docs

- clarify webapp operator key format checks
- update broken README logo asset

## 1.0.1 (2026-04-20)

### Fixes

- restore `sdk.api.getClusterSnapshot` as a deprecated alias to `sdk.api.toSolidityCluster` for `0.1.x` compatibility
- add explicit API method name mapping for `0.1.x` vs `1.x` in `README.md`

## 1.0.0 (2026-02-12)

### Features

- add support for ETH fees in SSV
- update ABIs and methods for new contracts/events
- add DAO module with methods, plus cluster/operator methods after ETH fees switch
- add computeFundingCost and rename a function
- add effectiveBalance to GraphQL queries (GetClusters/GetClusterBalance)
- expand argument types to accept raw share payload; harden tests
- add missing amount arg for migrate ETH cluster
- update contract addresses
- unify argument notation for generateKeyShares

### Fixes

- adjust cluster balance calculation logic
- use scaling coefficient and vUnits for getClusterBalance
- fix calcDepositFromRunway to use validator units
- fix CI

### Chore

- standardize code style (semicolons, single quotes)

## 0.2.0 (2024-04-17)

### Features

- pre-release boilerplate ([f15717e](https://github.com/crper/rollup-typescript-lib-boilerplate/commit/f15717e592462317754f479414db0fa8676c76b6))
