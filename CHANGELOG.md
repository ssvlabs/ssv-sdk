# 1.1.1 (2026-12-14)

### Fixes

- point hoodi at its new SSV contracts: setter `0x80b1D93D1b27d0C2f6Bf11F8A29337537De575d2`, getter `0x1CF2b0faf2137CeEfC308D79b0f5ed5EF8025D64`
  - the new registry starts empty: operators, clusters and validators from the retired hoodi contracts do not carry over and must be registered again

### Chores

- update dependencies, including `lodash-es` to `^4.18.1` (GHSA-r5fr-rjxr-66jc, GHSA-f23m-r3pf-42rh)
- resolve existing lint errors and apply Prettier 3.8.1 formatting

# 1.1.0 (2026-08-10)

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

# 1.0.2 (2026-05-21)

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

# 1.0.1 (2026-04-20)

### Fixes

- restore `sdk.api.getClusterSnapshot` as a deprecated alias to `sdk.api.toSolidityCluster` for `0.1.x` compatibility
- add explicit API method name mapping for `0.1.x` vs `1.x` in `README.md`

# 1.0.0 (2026-02-12)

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

# 0.2.0 (2024-04-17)

### Features

- pre-release boilerplate ([f15717e](https://github.com/crper/rollup-typescript-lib-boilerplate/commit/f15717e592462317754f479414db0fa8676c76b6))
