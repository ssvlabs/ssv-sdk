import { n as decodeOperatorPublicKey, C as stringifyBigints, E as tryCatch, H as getBeaconAPI, k as configArgsSchema, I as contracts, J as paid_graph_endpoints, L as graph_endpoints, M as rest_endpoints, D as toSolidityCluster, N as registerValidatorsByClusterSizeLimits, l as createClusterId, m as createEmptyCluster, w as isKeySharesItem, A as roundOperatorFee, O as globals, g as bigintMax, K as KeysharesValidationError, a as KeysharesValidationErrors, F as validateConsistentOperatorIds, B as sortNumbers, o as ensureNoKeysharesErrors, p as ensureValidatorsUniqueness, G as validateConsistentOperatorPublicKeys } from "./config-CJsRQiuR.mjs";
import { P, Q, R, S, T, U, V, W, X, Y, Z, $ } from "./config-CJsRQiuR.mjs";
import { isUndefined, isEqual } from "lodash-es";
import { isAddressEqual, decodeEventLog, encodeFunctionData, isAddress, getAddress, bytesToHex, encodeAbiParameters, parseAbiParameters, zeroAddress } from "viem";
import { GraphQLClient } from "graphql-request";
import { p as parseSharesData, e as decodeSharesHex, S as SSVKeys, v as validateRegisteredShares, o as ownedInput, r as resolveShareNetworkByInstance, i as itemLayout, f as payloadLayout, g as verifySharePoP, s as snapshotPayload, h as snapshotItem, j as ShareMetadataError, K as KeyShares, k as isPoPKeySharesItem, l as preparePoPItem, m as KeySharesFileError, a as KeySharesItem, n as ShareCreationError, E as EthereumWalletError, q as KeyStorePasswordError, t as createSharesFor, P as POP_FILE_VERSION, u as fileItemOf, L as LEGACY_WRITE_REFUSAL, w as writerContextProblem } from "./create-BVWjZcJg.mjs";
import { O, b, c, d } from "./create-BVWjZcJg.mjs";
var ClusterFeeAssetTypes = /* @__PURE__ */ ((ClusterFeeAssetTypes2) => {
  ClusterFeeAssetTypes2["ETH"] = "ETH";
  ClusterFeeAssetTypes2["SSV"] = "SSV";
  return ClusterFeeAssetTypes2;
})(ClusterFeeAssetTypes || {});
const GetClusterSnapshotDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetClusterSnapshot" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "cluster" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "active" } }, { "kind": "Field", "name": { "kind": "Name", "value": "validatorCount" } }, { "kind": "Field", "name": { "kind": "Name", "value": "balance" } }, { "kind": "Field", "name": { "kind": "Name", "value": "index" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndex" } }, { "kind": "Field", "name": { "kind": "Name", "value": "effectiveBalance" } }] } }] } }] };
const GetClusterDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetCluster" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "cluster" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "owner" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeAsset" } }, { "kind": "Field", "name": { "kind": "Name", "value": "active" } }, { "kind": "Field", "name": { "kind": "Name", "value": "validatorCount" } }, { "kind": "Field", "name": { "kind": "Name", "value": "balance" } }, { "kind": "Field", "name": { "kind": "Name", "value": "index" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndex" } }, { "kind": "Field", "name": { "kind": "Name", "value": "operatorIds" } }, { "kind": "Field", "name": { "kind": "Name", "value": "effectiveBalance" } }] } }] } }] };
const GetClustersDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetClusters" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "owner" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "String" } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "clusters" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "where" }, "value": { "kind": "ObjectValue", "fields": [{ "kind": "ObjectField", "name": { "kind": "Name", "value": "owner" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "owner" } } }] } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeAsset" } }, { "kind": "Field", "name": { "kind": "Name", "value": "active" } }, { "kind": "Field", "name": { "kind": "Name", "value": "validatorCount" } }, { "kind": "Field", "name": { "kind": "Name", "value": "balance" } }, { "kind": "Field", "name": { "kind": "Name", "value": "index" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndex" } }, { "kind": "Field", "name": { "kind": "Name", "value": "operatorIds" } }, { "kind": "Field", "name": { "kind": "Name", "value": "effectiveBalance" } }] } }] } }] };
const GetOwnerNonceDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetOwnerNonce" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "owner" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "account" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "owner" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "nonce" } }] } }] } }] };
const GetOwnerNonceByBlockDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetOwnerNonceByBlock" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "owner" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }, { "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "block" } }, "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "Int" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "account" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "owner" } } }, { "kind": "Argument", "name": { "kind": "Name", "value": "block" }, "value": { "kind": "ObjectValue", "fields": [{ "kind": "ObjectField", "name": { "kind": "Name", "value": "number" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "block" } } }] } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "nonce" } }] } }] } }] };
const GetOperatorDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetOperator" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "operator" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }, { "kind": "Field", "name": { "kind": "Name", "value": "publicKey" } }, { "kind": "Field", "name": { "kind": "Name", "value": "validatorCount" } }, { "kind": "Field", "name": { "kind": "Name", "value": "isPrivate" } }, { "kind": "Field", "name": { "kind": "Name", "value": "whitelistedContract" } }, { "kind": "Field", "name": { "kind": "Name", "value": "whitelisted" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }] } }] } }] } }] };
const GetOperatorsDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetOperators" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "operatorIds" } }, "type": { "kind": "NonNullType", "type": { "kind": "ListType", "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "String" } } } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "operators" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "where" }, "value": { "kind": "ObjectValue", "fields": [{ "kind": "ObjectField", "name": { "kind": "Name", "value": "id_in" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "operatorIds" } } }] } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }, { "kind": "Field", "name": { "kind": "Name", "value": "publicKey" } }, { "kind": "Field", "name": { "kind": "Name", "value": "validatorCount" } }, { "kind": "Field", "name": { "kind": "Name", "value": "isPrivate" } }, { "kind": "Field", "name": { "kind": "Name", "value": "whitelistedContract" } }, { "kind": "Field", "name": { "kind": "Name", "value": "fee" } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "whitelisted" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }] } }] } }] } }] };
const GetValidatorsDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetValidators" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "ids" } }, "type": { "kind": "NonNullType", "type": { "kind": "ListType", "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "Bytes" } } } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "validators" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "where" }, "value": { "kind": "ObjectValue", "fields": [{ "kind": "ObjectField", "name": { "kind": "Name", "value": "id_in" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "ids" } } }] } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }] } }] } }] };
const GetValidatorDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetValidator" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "validator" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "id" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "id" } }] } }] } }] };
const GetClusterBalanceDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetClusterBalance" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "clusterId" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }, { "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "daoAddress" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }, { "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "operatorIds" } }, "type": { "kind": "NonNullType", "type": { "kind": "ListType", "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "String" } } } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "daovalues" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "daoAddress" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "networkFee" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndex" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndexBlockNumber" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndexSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndexBlockNumberSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "liquidationThreshold" } }, { "kind": "Field", "name": { "kind": "Name", "value": "liquidationThresholdSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "minimumLiquidationCollateral" } }, { "kind": "Field", "name": { "kind": "Name", "value": "minimumLiquidationCollateralSSV" } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "operators" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "where" }, "value": { "kind": "ObjectValue", "fields": [{ "kind": "ObjectField", "name": { "kind": "Name", "value": "id_in" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "operatorIds" } } }] } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "fee" } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeIndex" } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeIndexBlockNumber" } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeIndexSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "feeIndexBlockNumberSSV" } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "cluster" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "clusterId" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "feeAsset" } }, { "kind": "Field", "name": { "kind": "Name", "value": "validatorCount" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndex" } }, { "kind": "Field", "name": { "kind": "Name", "value": "index" } }, { "kind": "Field", "name": { "kind": "Name", "value": "balance" } }, { "kind": "Field", "name": { "kind": "Name", "value": "effectiveBalance" } }] } }] } }] };
const GetDaoValuesDocument = { "kind": "Document", "definitions": [{ "kind": "OperationDefinition", "operation": "query", "name": { "kind": "Name", "value": "GetDaoValues" }, "variableDefinitions": [{ "kind": "VariableDefinition", "variable": { "kind": "Variable", "name": { "kind": "Name", "value": "daoAddress" } }, "type": { "kind": "NonNullType", "type": { "kind": "NamedType", "name": { "kind": "Name", "value": "ID" } } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "_meta" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "block" }, "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "number" } }] } }] } }, { "kind": "Field", "name": { "kind": "Name", "value": "daovalues" }, "arguments": [{ "kind": "Argument", "name": { "kind": "Name", "value": "id" }, "value": { "kind": "Variable", "name": { "kind": "Name", "value": "daoAddress" } } }], "selectionSet": { "kind": "SelectionSet", "selections": [{ "kind": "Field", "name": { "kind": "Name", "value": "networkFee" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndex" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndexBlockNumber" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndexSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "networkFeeIndexBlockNumberSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "liquidationThreshold" } }, { "kind": "Field", "name": { "kind": "Name", "value": "liquidationThresholdSSV" } }, { "kind": "Field", "name": { "kind": "Name", "value": "minimumLiquidationCollateral" } }, { "kind": "Field", "name": { "kind": "Name", "value": "minimumLiquidationCollateralSSV" } }] } }] } }] };
const requireSafeNumber = (rawValue, fieldName) => {
  if (rawValue === null || typeof rawValue === "undefined") {
    throw new Error(`Could not resolve ${fieldName}`);
  }
  const value = BigInt(rawValue);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`${fieldName} exceeds MAX_SAFE_INTEGER`);
  }
  return Number(value);
};
const getSnapshotBlockNumber = (response) => {
  if (response._meta?.block.number === null || typeof response._meta?.block.number === "undefined") {
    throw new Error(
      "Subgraph endpoint must support _meta.block.number for snapshot-aware SDK reads."
    );
  }
  return requireSafeNumber(
    response._meta.block.number,
    "snapshot block number"
  );
};
const mapOperator = (operator) => ({
  ...operator,
  publicKey: decodeOperatorPublicKey(operator.publicKey),
  whitelisted: operator.whitelisted.map((v) => v.id)
});
const withSnapshotBlock = (response, payload) => ({
  blockNumber: getSnapshotBlockNumber(response),
  ...payload
});
const getOwnerNonce = async (client, args) => {
  if (typeof args.block === "number") {
    const response2 = await client.request(
      GetOwnerNonceByBlockDocument,
      args
    );
    return {
      blockNumber: requireSafeNumber(args.block, "snapshot block number"),
      nonce: requireSafeNumber(response2.account?.nonce ?? "0", "owner nonce")
    };
  }
  const response = await client.request(
    GetOwnerNonceDocument,
    args
  );
  return withSnapshotBlock(response, {
    nonce: requireSafeNumber(response.account?.nonce ?? "0", "owner nonce")
  });
};
const getClusterSnapshot = async (client, args) => {
  const response = await client.request(
    GetClusterSnapshotDocument,
    args
  );
  return withSnapshotBlock(response, {
    cluster: response.cluster
  });
};
const getCluster = async (client, args) => {
  const response = await client.request(
    GetClusterDocument,
    args
  );
  return withSnapshotBlock(response, {
    cluster: response.cluster
  });
};
const getClusters = async (client, args) => {
  const response = await client.request(
    GetClustersDocument,
    args
  );
  return withSnapshotBlock(response, {
    clusters: response.clusters
  });
};
const getOperator = async (client, args) => {
  const response = await client.request(
    GetOperatorDocument,
    args
  );
  return withSnapshotBlock(response, {
    operator: response.operator ? mapOperator(response.operator) : null
  });
};
const getOperators = async (client, args) => {
  const response = await client.request(
    GetOperatorsDocument,
    args
  );
  return withSnapshotBlock(response, {
    operators: response.operators.map(mapOperator)
  });
};
const getValidators = async (client, args) => {
  const response = await client.request(
    GetValidatorsDocument,
    args
  );
  return withSnapshotBlock(response, {
    validators: response.validators
  });
};
const getValidator = async (client, args) => {
  const response = await client.request(
    GetValidatorDocument,
    args
  );
  return withSnapshotBlock(response, {
    validator: response.validator
  });
};
const getClusterBalance$1 = async (client, args) => {
  const response = await client.request(
    GetClusterBalanceDocument,
    args
  );
  return withSnapshotBlock(response, {
    cluster: response.cluster,
    daovalues: response.daovalues,
    operators: response.operators
  });
};
const getDaoValues = async (client, args) => {
  const response = await client.request(
    GetDaoValuesDocument,
    args
  );
  return withSnapshotBlock(response, {
    daovalues: response.daovalues
  });
};
const getQueries = (client) => ({
  getOwnerNonce: getOwnerNonce.bind(null, client),
  getClusterSnapshot: getClusterSnapshot.bind(null, client),
  getCluster: getCluster.bind(null, client),
  getClusters: getClusters.bind(null, client),
  getOperator: getOperator.bind(null, client),
  getOperators: getOperators.bind(null, client),
  getValidators: getValidators.bind(null, client),
  getValidator: getValidator.bind(null, client),
  getClusterBalance: getClusterBalance$1.bind(null, client),
  getDaoValues: getDaoValues.bind(null, client)
});
const MainnetV4GetterABI = [
  {
    inputs: [],
    stateMutability: "nonpayable",
    type: "constructor"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "contractAddress",
        type: "address"
      }
    ],
    name: "AddressIsWhitelistingContract",
    type: "error"
  },
  {
    inputs: [],
    name: "AlreadyVoted",
    type: "error"
  },
  {
    inputs: [],
    name: "ApprovalNotWithinTimeframe",
    type: "error"
  },
  {
    inputs: [],
    name: "CallerNotOwner",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "caller",
        type: "address"
      },
      {
        internalType: "address",
        name: "owner",
        type: "address"
      }
    ],
    name: "CallerNotOwnerWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "CallerNotWhitelisted",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "CallerNotWhitelistedWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterAlreadyEnabled",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterDoesNotExist",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterIsLiquidated",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterNotLiquidatable",
    type: "error"
  },
  {
    inputs: [],
    name: "EBBelowMinimum",
    type: "error"
  },
  {
    inputs: [],
    name: "EBExceedsMaximum",
    type: "error"
  },
  {
    inputs: [],
    name: "ETHTransferFailed",
    type: "error"
  },
  {
    inputs: [],
    name: "EmptyPublicKeysList",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "ExceedValidatorLimit",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "ExceedValidatorLimitWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeExceedsIncreaseLimit",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeIncreaseNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeTooHigh",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeTooLow",
    type: "error"
  },
  {
    inputs: [],
    name: "FutureBlockNumber",
    type: "error"
  },
  {
    inputs: [],
    name: "IncorrectClusterState",
    type: "error"
  },
  {
    inputs: [],
    name: "IncorrectClusterVersion",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint8",
        name: "operatorVersion",
        type: "uint8"
      }
    ],
    name: "IncorrectOperatorVersion",
    type: "error"
  },
  {
    inputs: [],
    name: "IncorrectValidatorState",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      }
    ],
    name: "IncorrectValidatorStateWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "InsufficientBalance",
    type: "error"
  },
  {
    inputs: [],
    name: "InsufficientCSSVSupply",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOperatorFeeIncreaseLimit",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOperatorFeeRange",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOperatorIdsLength",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOracleId",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidProof",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidPublicKeyLength",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidQuorum",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidToken",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidWhitelistAddressesLength",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "contractAddress",
        type: "address"
      }
    ],
    name: "InvalidWhitelistingContract",
    type: "error"
  },
  {
    inputs: [],
    name: "LegacyOperatorFeeDeclarationInvalid",
    type: "error"
  },
  {
    inputs: [],
    name: "MaxPrecisionExceeded",
    type: "error"
  },
  {
    inputs: [],
    name: "MaxRequestsAmountReached",
    type: "error"
  },
  {
    inputs: [],
    name: "MaxValueExceeded",
    type: "error"
  },
  {
    inputs: [],
    name: "MustUseLatestRoot",
    type: "error"
  },
  {
    inputs: [],
    name: "NewBlockPeriodIsBelowMinimum",
    type: "error"
  },
  {
    inputs: [],
    name: "NoFeeDeclared",
    type: "error"
  },
  {
    inputs: [],
    name: "NotCSSV",
    type: "error"
  },
  {
    inputs: [],
    name: "NotOracle",
    type: "error"
  },
  {
    inputs: [],
    name: "NothingToClaim",
    type: "error"
  },
  {
    inputs: [],
    name: "NothingToWithdraw",
    type: "error"
  },
  {
    inputs: [],
    name: "OperatorAlreadyExists",
    type: "error"
  },
  {
    inputs: [],
    name: "OperatorDoesNotExist",
    type: "error"
  },
  {
    inputs: [],
    name: "OperatorsListNotUnique",
    type: "error"
  },
  {
    inputs: [],
    name: "OracleAlreadyAssigned",
    type: "error"
  },
  {
    inputs: [],
    name: "PublicKeysSharesLengthMismatch",
    type: "error"
  },
  {
    inputs: [],
    name: "RootNotFound",
    type: "error"
  },
  {
    inputs: [],
    name: "SameFeeChangeNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "SameOracleAddressNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "StakeTooLow",
    type: "error"
  },
  {
    inputs: [],
    name: "StaleBlockNumber",
    type: "error"
  },
  {
    inputs: [],
    name: "StaleUpdate",
    type: "error"
  },
  {
    inputs: [],
    name: "TargetModuleDoesNotExist",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint8",
        name: "moduleId",
        type: "uint8"
      }
    ],
    name: "TargetModuleDoesNotExistWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "TokenTransferFailed",
    type: "error"
  },
  {
    inputs: [],
    name: "UnsortedOperatorsList",
    type: "error"
  },
  {
    inputs: [],
    name: "UnstakeAmountExceedsBalance",
    type: "error"
  },
  {
    inputs: [],
    name: "UpdateTooFrequent",
    type: "error"
  },
  {
    inputs: [],
    name: "ValidatorAlreadyExists",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      }
    ],
    name: "ValidatorAlreadyExistsWithData",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        internalType: "address",
        name: "owner",
        type: "address"
      }
    ],
    name: "ValidatorAlreadyRegistered",
    type: "error"
  },
  {
    inputs: [],
    name: "ValidatorDoesNotExist",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAddress",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAddressNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAmount",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroCSSVSupply",
    type: "error"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "address",
        name: "previousAdmin",
        type: "address"
      },
      {
        indexed: false,
        internalType: "address",
        name: "newAdmin",
        type: "address"
      }
    ],
    name: "AdminChanged",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "beacon",
        type: "address"
      }
    ],
    name: "BeaconUpgraded",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint8",
        name: "version",
        type: "uint8"
      }
    ],
    name: "Initialized",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "previousOwner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "OwnershipTransferStarted",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "previousOwner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "OwnershipTransferred",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "implementation",
        type: "address"
      }
    ],
    name: "Upgraded",
    type: "event"
  },
  {
    inputs: [],
    name: "accEthPerShare",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "acceptOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "cooldownDuration",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getActiveOracleIds",
    outputs: [
      {
        internalType: "uint32[4]",
        name: "",
        type: "uint32[4]"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "getBalance",
    outputs: [
      {
        internalType: "uint256",
        name: "balance",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "getBalanceSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "balance",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "getBurnRate",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "getBurnRateSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      }
    ],
    name: "getClusterAssetType",
    outputs: [
      {
        internalType: "uint8",
        name: "",
        type: "uint8"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "blockNum",
        type: "uint64"
      }
    ],
    name: "getCommittedRoot",
    outputs: [
      {
        internalType: "bytes32",
        name: "",
        type: "bytes32"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "getEffectiveBalance",
    outputs: [
      {
        internalType: "uint32",
        name: "effectiveBalance",
        type: "uint32"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getLiquidationThresholdPeriod",
    outputs: [
      {
        internalType: "uint64",
        name: "",
        type: "uint64"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getLiquidationThresholdPeriodSSV",
    outputs: [
      {
        internalType: "uint64",
        name: "",
        type: "uint64"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getMaximumOperatorFee",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getMaximumOperatorFeeSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getMinimumLiquidationCollateral",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getMinimumLiquidationCollateralSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getMinimumOperatorEthFee",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getNetworkEarnings",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getNetworkEarningsSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getNetworkFee",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getNetworkFeeSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getNetworkValidatorsCount",
    outputs: [
      {
        internalType: "uint32",
        name: "",
        type: "uint32"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "getOperatorById",
    outputs: [
      {
        components: [
          {
            internalType: "address",
            name: "owner",
            type: "address"
          },
          {
            internalType: "uint256",
            name: "fee",
            type: "uint256"
          },
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "address",
            name: "whitelistedAddress",
            type: "address"
          },
          {
            internalType: "bool",
            name: "isPrivate",
            type: "bool"
          },
          {
            internalType: "bool",
            name: "isActive",
            type: "bool"
          }
        ],
        internalType: "struct ISSVViewsTypes.OperatorData",
        name: "",
        type: "tuple"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "getOperatorByIdSSV",
    outputs: [
      {
        components: [
          {
            internalType: "address",
            name: "owner",
            type: "address"
          },
          {
            internalType: "uint256",
            name: "fee",
            type: "uint256"
          },
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "address",
            name: "whitelistedAddress",
            type: "address"
          },
          {
            internalType: "bool",
            name: "isPrivate",
            type: "bool"
          },
          {
            internalType: "bool",
            name: "isActive",
            type: "bool"
          }
        ],
        internalType: "struct ISSVViewsTypes.OperatorData",
        name: "",
        type: "tuple"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "getOperatorDeclaredFee",
    outputs: [
      {
        components: [
          {
            internalType: "bool",
            name: "isFeeDeclared",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "fee",
            type: "uint256"
          },
          {
            internalType: "uint64",
            name: "approvalBeginTime",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "approvalEndTime",
            type: "uint64"
          }
        ],
        internalType: "struct ISSVViewsTypes.OperatorDeclaredFeeData",
        name: "",
        type: "tuple"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "id",
        type: "uint64"
      }
    ],
    name: "getOperatorEarnings",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "id",
        type: "uint64"
      }
    ],
    name: "getOperatorEarningsSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "getOperatorFee",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getOperatorFeeIncreaseLimit",
    outputs: [
      {
        internalType: "uint64",
        name: "",
        type: "uint64"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getOperatorFeePeriods",
    outputs: [
      {
        components: [
          {
            internalType: "uint64",
            name: "declarePeriod",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "executePeriod",
            type: "uint64"
          }
        ],
        internalType: "struct ISSVViewsTypes.OperatorFeePeriodsData",
        name: "",
        type: "tuple"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "getOperatorFeeSSV",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint32",
        name: "oracleId",
        type: "uint32"
      }
    ],
    name: "getOracle",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint32",
        name: "oracleId",
        type: "uint32"
      }
    ],
    name: "getOracleWeight",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getQuorumBps",
    outputs: [
      {
        internalType: "uint16",
        name: "",
        type: "uint16"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      }
    ],
    name: "getValidator",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getValidatorsPerOperatorLimit",
    outputs: [
      {
        internalType: "uint32",
        name: "",
        type: "uint32"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "getVersion",
    outputs: [
      {
        internalType: "string",
        name: "",
        type: "string"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        internalType: "address",
        name: "whitelistedAddress",
        type: "address"
      }
    ],
    name: "getWhitelistedOperators",
    outputs: [
      {
        internalType: "uint64[]",
        name: "whitelistedOperatorIds",
        type: "uint64[]"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "contract ISSVViews",
        name: "ssvNetwork_",
        type: "address"
      }
    ],
    name: "initialize",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "addressToCheck",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "operatorId",
        type: "uint256"
      },
      {
        internalType: "address",
        name: "whitelistingContract",
        type: "address"
      }
    ],
    name: "isAddressWhitelistedInWhitelistingContract",
    outputs: [
      {
        internalType: "bool",
        name: "isWhitelisted",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "isLiquidatable",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "isLiquidatableSSV",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "isLiquidated",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "contractAddress",
        type: "address"
      }
    ],
    name: "isWhitelistingContract",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "owner",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "pendingOwner",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "user",
        type: "address"
      }
    ],
    name: "pendingUnstake",
    outputs: [
      {
        components: [
          {
            internalType: "uint256",
            name: "amount",
            type: "uint256"
          },
          {
            internalType: "uint256",
            name: "unlockTime",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVViewsTypes.UnstakeRequestsData[]",
        name: "",
        type: "tuple[]"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "user",
        type: "address"
      }
    ],
    name: "previewClaimableEth",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "proxiableUUID",
    outputs: [
      {
        internalType: "bytes32",
        name: "",
        type: "bytes32"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "renounceOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "ssvNetwork",
    outputs: [
      {
        internalType: "contract ISSVViews",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "user",
        type: "address"
      }
    ],
    name: "stakedBalanceOf",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "stakingEthPoolBalance",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "totalStaked",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "transferOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newImplementation",
        type: "address"
      }
    ],
    name: "upgradeTo",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newImplementation",
        type: "address"
      },
      {
        internalType: "bytes",
        name: "data",
        type: "bytes"
      }
    ],
    name: "upgradeToAndCall",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  }
];
const MainnetV4SetterABI = [
  {
    inputs: [],
    stateMutability: "nonpayable",
    type: "constructor"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "contractAddress",
        type: "address"
      }
    ],
    name: "AddressIsWhitelistingContract",
    type: "error"
  },
  {
    inputs: [],
    name: "AlreadyVoted",
    type: "error"
  },
  {
    inputs: [],
    name: "ApprovalNotWithinTimeframe",
    type: "error"
  },
  {
    inputs: [],
    name: "CallerNotOwner",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "caller",
        type: "address"
      },
      {
        internalType: "address",
        name: "owner",
        type: "address"
      }
    ],
    name: "CallerNotOwnerWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "CallerNotWhitelisted",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "CallerNotWhitelistedWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterAlreadyEnabled",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterDoesNotExist",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterIsLiquidated",
    type: "error"
  },
  {
    inputs: [],
    name: "ClusterNotLiquidatable",
    type: "error"
  },
  {
    inputs: [],
    name: "EBBelowMinimum",
    type: "error"
  },
  {
    inputs: [],
    name: "EBExceedsMaximum",
    type: "error"
  },
  {
    inputs: [],
    name: "ETHTransferFailed",
    type: "error"
  },
  {
    inputs: [],
    name: "EmptyPublicKeysList",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "ExceedValidatorLimit",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "ExceedValidatorLimitWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeExceedsIncreaseLimit",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeIncreaseNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeTooHigh",
    type: "error"
  },
  {
    inputs: [],
    name: "FeeTooLow",
    type: "error"
  },
  {
    inputs: [],
    name: "FutureBlockNumber",
    type: "error"
  },
  {
    inputs: [],
    name: "IncorrectClusterState",
    type: "error"
  },
  {
    inputs: [],
    name: "IncorrectClusterVersion",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint8",
        name: "operatorVersion",
        type: "uint8"
      }
    ],
    name: "IncorrectOperatorVersion",
    type: "error"
  },
  {
    inputs: [],
    name: "IncorrectValidatorState",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      }
    ],
    name: "IncorrectValidatorStateWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "InsufficientBalance",
    type: "error"
  },
  {
    inputs: [],
    name: "InsufficientCSSVSupply",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOperatorFeeIncreaseLimit",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOperatorFeeRange",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOperatorIdsLength",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidOracleId",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidProof",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidPublicKeyLength",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidQuorum",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidToken",
    type: "error"
  },
  {
    inputs: [],
    name: "InvalidWhitelistAddressesLength",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "contractAddress",
        type: "address"
      }
    ],
    name: "InvalidWhitelistingContract",
    type: "error"
  },
  {
    inputs: [],
    name: "LegacyOperatorFeeDeclarationInvalid",
    type: "error"
  },
  {
    inputs: [],
    name: "MaxPrecisionExceeded",
    type: "error"
  },
  {
    inputs: [],
    name: "MaxRequestsAmountReached",
    type: "error"
  },
  {
    inputs: [],
    name: "MaxValueExceeded",
    type: "error"
  },
  {
    inputs: [],
    name: "MustUseLatestRoot",
    type: "error"
  },
  {
    inputs: [],
    name: "NewBlockPeriodIsBelowMinimum",
    type: "error"
  },
  {
    inputs: [],
    name: "NoFeeDeclared",
    type: "error"
  },
  {
    inputs: [],
    name: "NotCSSV",
    type: "error"
  },
  {
    inputs: [],
    name: "NotOracle",
    type: "error"
  },
  {
    inputs: [],
    name: "NothingToClaim",
    type: "error"
  },
  {
    inputs: [],
    name: "NothingToWithdraw",
    type: "error"
  },
  {
    inputs: [],
    name: "OperatorAlreadyExists",
    type: "error"
  },
  {
    inputs: [],
    name: "OperatorDoesNotExist",
    type: "error"
  },
  {
    inputs: [],
    name: "OperatorsListNotUnique",
    type: "error"
  },
  {
    inputs: [],
    name: "OracleAlreadyAssigned",
    type: "error"
  },
  {
    inputs: [],
    name: "PublicKeysSharesLengthMismatch",
    type: "error"
  },
  {
    inputs: [],
    name: "RootNotFound",
    type: "error"
  },
  {
    inputs: [],
    name: "SameFeeChangeNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "SameOracleAddressNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "StakeTooLow",
    type: "error"
  },
  {
    inputs: [],
    name: "StaleBlockNumber",
    type: "error"
  },
  {
    inputs: [],
    name: "StaleUpdate",
    type: "error"
  },
  {
    inputs: [],
    name: "TargetModuleDoesNotExist",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "uint8",
        name: "moduleId",
        type: "uint8"
      }
    ],
    name: "TargetModuleDoesNotExistWithData",
    type: "error"
  },
  {
    inputs: [],
    name: "TokenTransferFailed",
    type: "error"
  },
  {
    inputs: [],
    name: "UnsortedOperatorsList",
    type: "error"
  },
  {
    inputs: [],
    name: "UnstakeAmountExceedsBalance",
    type: "error"
  },
  {
    inputs: [],
    name: "UpdateTooFrequent",
    type: "error"
  },
  {
    inputs: [],
    name: "ValidatorAlreadyExists",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      }
    ],
    name: "ValidatorAlreadyExistsWithData",
    type: "error"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        internalType: "address",
        name: "owner",
        type: "address"
      }
    ],
    name: "ValidatorAlreadyRegistered",
    type: "error"
  },
  {
    inputs: [],
    name: "ValidatorDoesNotExist",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAddress",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAddressNotAllowed",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroAmount",
    type: "error"
  },
  {
    inputs: [],
    name: "ZeroCSSVSupply",
    type: "error"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "address",
        name: "previousAdmin",
        type: "address"
      },
      {
        indexed: false,
        internalType: "address",
        name: "newAdmin",
        type: "address"
      }
    ],
    name: "AdminChanged",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "beacon",
        type: "address"
      }
    ],
    name: "BeaconUpgraded",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "blockNum",
        type: "uint64"
      },
      {
        indexed: false,
        internalType: "uint32",
        name: "effectiveBalance",
        type: "uint32"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ClusterBalanceUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ClusterDeposited",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ClusterLiquidated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "ethDeposited",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "ssvRefunded",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint32",
        name: "effectiveBalance",
        type: "uint32"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ClusterMigratedToETH",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ClusterReactivated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ClusterWithdrawn",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64",
        name: "newCooldownDuration",
        type: "uint64"
      }
    ],
    name: "CooldownDurationUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64",
        name: "value",
        type: "uint64"
      }
    ],
    name: "DeclareOperatorFeePeriodUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "token",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "to",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "ERC20Rescued",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64",
        name: "value",
        type: "uint64"
      }
    ],
    name: "ExecuteOperatorFeePeriodUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "address",
        name: "recipientAddress",
        type: "address"
      }
    ],
    name: "FeeRecipientAddressUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "newFeesWei",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "accEthPerShare",
        type: "uint256"
      }
    ],
    name: "FeesSynced",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint8",
        name: "version",
        type: "uint8"
      }
    ],
    name: "Initialized",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64",
        name: "value",
        type: "uint64"
      }
    ],
    name: "LiquidationThresholdPeriodSSVUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64",
        name: "value",
        type: "uint64"
      }
    ],
    name: "LiquidationThresholdPeriodUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint32",
        name: "newMinBlocksBetweenUpdates",
        type: "uint32"
      }
    ],
    name: "MinBlocksBetweenUpdatesUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      }
    ],
    name: "MinimumLiquidationCollateralSSVUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      }
    ],
    name: "MinimumLiquidationCollateralUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "minFee",
        type: "uint256"
      }
    ],
    name: "MinimumOperatorEthFeeUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "enum SSVModules",
        name: "moduleId",
        type: "uint8"
      },
      {
        indexed: false,
        internalType: "address",
        name: "moduleAddress",
        type: "address"
      }
    ],
    name: "ModuleUpgraded",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "address",
        name: "recipient",
        type: "address"
      }
    ],
    name: "NetworkEarningsWithdrawn",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "oldFee",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "newFee",
        type: "uint256"
      }
    ],
    name: "NetworkFeeUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "oldFee",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "newFee",
        type: "uint256"
      }
    ],
    name: "NetworkFeeUpdatedSSV",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      }
    ],
    name: "OperatorAdded",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "OperatorFeeDeclarationCancelled",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "blockNumber",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      }
    ],
    name: "OperatorFeeDeclared",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "blockNumber",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      }
    ],
    name: "OperatorFeeExecuted",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64",
        name: "value",
        type: "uint64"
      }
    ],
    name: "OperatorFeeIncreaseLimitUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "maxFee",
        type: "uint256"
      }
    ],
    name: "OperatorMaximumFeeUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "address[]",
        name: "whitelistAddresses",
        type: "address[]"
      }
    ],
    name: "OperatorMultipleWhitelistRemoved",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "address[]",
        name: "whitelistAddresses",
        type: "address[]"
      }
    ],
    name: "OperatorMultipleWhitelistUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "bool",
        name: "toPrivate",
        type: "bool"
      }
    ],
    name: "OperatorPrivacyStatusUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "OperatorRemoved",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        indexed: false,
        internalType: "address",
        name: "whitelisted",
        type: "address"
      }
    ],
    name: "OperatorWhitelistUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "address",
        name: "whitelistingContract",
        type: "address"
      }
    ],
    name: "OperatorWhitelistingContractUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      }
    ],
    name: "OperatorWithdrawn",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      }
    ],
    name: "OperatorWithdrawnSSV",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint32",
        name: "oracleId",
        type: "uint32"
      },
      {
        indexed: true,
        internalType: "address",
        name: "oldOracle",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "newOracle",
        type: "address"
      }
    ],
    name: "OracleReplaced",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "previousOwner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "OwnershipTransferStarted",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "previousOwner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "OwnershipTransferred",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint16",
        name: "newQuorum",
        type: "uint16"
      }
    ],
    name: "QuorumUpdated",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "user",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "RewardsClaimed",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "user",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "pending",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "accrued",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "userIndex",
        type: "uint256"
      }
    ],
    name: "RewardsSettled",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "bytes32",
        name: "merkleRoot",
        type: "bytes32"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "blockNum",
        type: "uint64"
      }
    ],
    name: "RootCommitted",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "string",
        name: "version",
        type: "string"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "blockNumber",
        type: "uint256"
      }
    ],
    name: "SSVNetworkUpgradeBlock",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "user",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "Staked",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "user",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "unlockTime",
        type: "uint256"
      }
    ],
    name: "UnstakeRequested",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "user",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "UnstakedWithdrawn",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "implementation",
        type: "address"
      }
    ],
    name: "Upgraded",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        indexed: false,
        internalType: "bytes",
        name: "shares",
        type: "bytes"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ValidatorAdded",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      }
    ],
    name: "ValidatorExited",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        indexed: false,
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        indexed: false,
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "ValidatorRemoved",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "bytes32",
        name: "merkleRoot",
        type: "bytes32"
      },
      {
        indexed: true,
        internalType: "uint64",
        name: "blockNum",
        type: "uint64"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "accumulatedWeight",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "quorum",
        type: "uint256"
      },
      {
        indexed: false,
        internalType: "uint32",
        name: "oracleId",
        type: "uint32"
      },
      {
        indexed: false,
        internalType: "address",
        name: "oracle",
        type: "address"
      }
    ],
    name: "WeightedRootProposed",
    type: "event"
  },
  {
    stateMutability: "nonpayable",
    type: "fallback"
  },
  {
    inputs: [],
    name: "acceptOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes[]",
        name: "publicKeys",
        type: "bytes[]"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      }
    ],
    name: "bulkExitValidator",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes[]",
        name: "publicKeys",
        type: "bytes[]"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        internalType: "bytes[]",
        name: "sharesData",
        type: "bytes[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "bulkRegisterValidator",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes[]",
        name: "publicKeys",
        type: "bytes[]"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "bulkRemoveValidator",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "cancelDeclaredOperatorFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "claimEthRewards",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes32",
        name: "merkleRoot",
        type: "bytes32"
      },
      {
        internalType: "uint64",
        name: "blockNum",
        type: "uint64"
      }
    ],
    name: "commitRoot",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      }
    ],
    name: "declareOperatorFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "deposit",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "executeOperatorFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      }
    ],
    name: "exitValidator",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "getVersion",
    outputs: [
      {
        internalType: "string",
        name: "version",
        type: "string"
      }
    ],
    stateMutability: "pure",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "contract IERC20",
        name: "token_",
        type: "address"
      },
      {
        internalType: "contract ISSVOperators",
        name: "ssvOperators_",
        type: "address"
      },
      {
        internalType: "contract ISSVClusters",
        name: "ssvClusters_",
        type: "address"
      },
      {
        internalType: "contract ISSVDAO",
        name: "ssvDAO_",
        type: "address"
      },
      {
        internalType: "contract ISSVViews",
        name: "ssvViews_",
        type: "address"
      },
      {
        components: [
          {
            internalType: "uint64",
            name: "minimumBlocksBeforeLiquidation",
            type: "uint64"
          },
          {
            internalType: "uint256",
            name: "minimumLiquidationCollateral",
            type: "uint256"
          },
          {
            internalType: "uint32",
            name: "validatorsPerOperatorLimit",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "declareOperatorFeePeriod",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "executeOperatorFeePeriod",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "operatorMaxFeeIncrease",
            type: "uint64"
          },
          {
            internalType: "uint32[4]",
            name: "defaultOracleIds",
            type: "uint32[4]"
          },
          {
            internalType: "uint16",
            name: "quorumBps",
            type: "uint16"
          }
        ],
        internalType: "struct ISSVNetwork.NetworkInitParams",
        name: "params",
        type: "tuple"
      }
    ],
    name: "initialize",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "liquidate",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "liquidateSSV",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "migrateClusterToETH",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "from",
        type: "address"
      },
      {
        internalType: "address",
        name: "to",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "onCSSVTransfer",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "owner",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "pendingOwner",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "proxiableUUID",
    outputs: [
      {
        internalType: "bytes32",
        name: "",
        type: "bytes32"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "reactivate",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      }
    ],
    name: "reduceOperatorFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      },
      {
        internalType: "bool",
        name: "setPrivate",
        type: "bool"
      }
    ],
    name: "registerOperator",
    outputs: [
      {
        internalType: "uint64",
        name: "id",
        type: "uint64"
      }
    ],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        internalType: "bytes",
        name: "sharesData",
        type: "bytes"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "registerValidator",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "removeOperator",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      }
    ],
    name: "removeOperatorsWhitelistingContract",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        internalType: "address[]",
        name: "whitelistAddresses",
        type: "address[]"
      }
    ],
    name: "removeOperatorsWhitelists",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "bytes",
        name: "publicKey",
        type: "bytes"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "removeValidator",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "renounceOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint32",
        name: "oracleId",
        type: "uint32"
      },
      {
        internalType: "address",
        name: "newOracle",
        type: "address"
      }
    ],
    name: "replaceOracle",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "requestUnstake",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "token",
        type: "address"
      },
      {
        internalType: "address",
        name: "to",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "rescueERC20",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "recipientAddress",
        type: "address"
      }
    ],
    name: "setFeeRecipientAddress",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      }
    ],
    name: "setOperatorsPrivateUnchecked",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      }
    ],
    name: "setOperatorsPublicUnchecked",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        internalType: "contract ISSVWhitelistingContract",
        name: "whitelistingContract",
        type: "address"
      }
    ],
    name: "setOperatorsWhitelistingContract",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        internalType: "address[]",
        name: "whitelistAddresses",
        type: "address[]"
      }
    ],
    name: "setOperatorsWhitelists",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "stake",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "syncFees",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "transferOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "blockNum",
        type: "uint64"
      },
      {
        internalType: "address",
        name: "clusterOwner",
        type: "address"
      },
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      },
      {
        internalType: "uint32",
        name: "effectiveBalance",
        type: "uint32"
      },
      {
        internalType: "bytes32[]",
        name: "merkleProof",
        type: "bytes32[]"
      }
    ],
    name: "updateClusterBalance",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "timeInSeconds",
        type: "uint64"
      }
    ],
    name: "updateDeclareOperatorFeePeriod",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "timeInSeconds",
        type: "uint64"
      }
    ],
    name: "updateExecuteOperatorFeePeriod",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "blocks",
        type: "uint64"
      }
    ],
    name: "updateLiquidationThresholdPeriod",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "blocks",
        type: "uint64"
      }
    ],
    name: "updateLiquidationThresholdPeriodSSV",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "maxFee",
        type: "uint256"
      }
    ],
    name: "updateMaximumOperatorFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint32",
        name: "blocks",
        type: "uint32"
      }
    ],
    name: "updateMinBlocksBetweenUpdates",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "updateMinimumLiquidationCollateral",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "updateMinimumLiquidationCollateralSSV",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "minFee",
        type: "uint256"
      }
    ],
    name: "updateMinimumOperatorEthFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "enum SSVModules",
        name: "moduleId",
        type: "uint8"
      },
      {
        internalType: "address",
        name: "moduleAddress",
        type: "address"
      }
    ],
    name: "updateModule",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      }
    ],
    name: "updateNetworkFee",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "fee",
        type: "uint256"
      }
    ],
    name: "updateNetworkFeeSSV",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "percentage",
        type: "uint64"
      }
    ],
    name: "updateOperatorFeeIncreaseLimit",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint16",
        name: "quorum",
        type: "uint16"
      }
    ],
    name: "updateQuorumBps",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "duration",
        type: "uint64"
      }
    ],
    name: "updateUnstakeCooldownDuration",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newImplementation",
        type: "address"
      }
    ],
    name: "upgradeTo",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newImplementation",
        type: "address"
      },
      {
        internalType: "bytes",
        name: "data",
        type: "bytes"
      }
    ],
    name: "upgradeToAndCall",
    outputs: [],
    stateMutability: "payable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64[]",
        name: "operatorIds",
        type: "uint64[]"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      },
      {
        components: [
          {
            internalType: "uint32",
            name: "validatorCount",
            type: "uint32"
          },
          {
            internalType: "uint64",
            name: "networkFeeIndex",
            type: "uint64"
          },
          {
            internalType: "uint64",
            name: "index",
            type: "uint64"
          },
          {
            internalType: "bool",
            name: "active",
            type: "bool"
          },
          {
            internalType: "uint256",
            name: "balance",
            type: "uint256"
          }
        ],
        internalType: "struct ISSVNetworkCore.Cluster",
        name: "cluster",
        type: "tuple"
      }
    ],
    name: "withdraw",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "withdrawAllOperatorEarnings",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "withdrawAllOperatorEarningsSSV",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      }
    ],
    name: "withdrawAllVersionOperatorEarnings",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "withdrawNetworkSSVEarnings",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "withdrawOperatorEarnings",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint64",
        name: "operatorId",
        type: "uint64"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "withdrawOperatorEarningsSSV",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "withdrawUnlocked",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  }
];
const TokenABI = [
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "spender",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      }
    ],
    name: "Approval",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "previousOwner",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "OwnershipTransferred",
    type: "event"
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "from",
        type: "address"
      },
      {
        indexed: true,
        internalType: "address",
        name: "to",
        type: "address"
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "value",
        type: "uint256"
      }
    ],
    name: "Transfer",
    type: "event"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "owner",
        type: "address"
      },
      {
        internalType: "address",
        name: "spender",
        type: "address"
      }
    ],
    name: "allowance",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "spender",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "approve",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "account",
        type: "address"
      }
    ],
    name: "balanceOf",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "burn",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "account",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "burnFrom",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "decimals",
    outputs: [
      {
        internalType: "uint8",
        name: "",
        type: "uint8"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "spender",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "subtractedValue",
        type: "uint256"
      }
    ],
    name: "decreaseAllowance",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "spender",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "addedValue",
        type: "uint256"
      }
    ],
    name: "increaseAllowance",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "initialize",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "to",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "mint",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "name",
    outputs: [
      {
        internalType: "string",
        name: "",
        type: "string"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "owner",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "renounceOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [],
    name: "symbol",
    outputs: [
      {
        internalType: "string",
        name: "",
        type: "string"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [],
    name: "totalSupply",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256"
      }
    ],
    stateMutability: "view",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "recipient",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "transfer",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "sender",
        type: "address"
      },
      {
        internalType: "address",
        name: "recipient",
        type: "address"
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256"
      }
    ],
    name: "transferFrom",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool"
      }
    ],
    stateMutability: "nonpayable",
    type: "function"
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newOwner",
        type: "address"
      }
    ],
    name: "transferOwnership",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  }
];
class MissingAbiParameterError extends Error {
  code = "MISSING_ABI_PARAMETER";
  functionName;
  parameterName;
  parameterIndex;
  constructor({
    functionName,
    parameterName,
    parameterIndex
  }) {
    super(
      `Missing required ABI parameter "${parameterName}" for function "${functionName}" at index ${parameterIndex}.`
    );
    this.name = "MissingAbiParameterError";
    this.functionName = functionName;
    this.parameterName = parameterName;
    this.parameterIndex = parameterIndex;
  }
}
const paramsToArray = ({
  params,
  abiFunction
}) => {
  const args = abiFunction.inputs.map((param, parameterIndex) => {
    const parameterName = param.name;
    if (!parameterName || isUndefined(params[parameterName])) {
      throw new MissingAbiParameterError({
        functionName: abiFunction.name,
        parameterName: parameterName || `<unnamed_${parameterIndex}>`,
        parameterIndex
      });
    }
    return params[parameterName];
  });
  return stringifyBigints(args);
};
function normalize(strArray) {
  const resultArray = [];
  if (strArray.length === 0) {
    return "";
  }
  strArray = strArray.filter((part) => part !== "");
  if (typeof strArray[0] !== "string") {
    throw new TypeError("Url must be a string. Received " + strArray[0]);
  }
  if (strArray[0].match(/^[^/:]+:\/*$/) && strArray.length > 1) {
    strArray[0] = strArray.shift() + strArray[0];
  }
  if (strArray[0] === "/" && strArray.length > 1) {
    strArray[0] = strArray.shift() + strArray[0];
  }
  if (strArray[0].match(/^file:\/\/\//)) {
    strArray[0] = strArray[0].replace(/^([^/:]+):\/*/, "$1:///");
  } else if (!strArray[0].match(/^\[.*:.*\]/)) {
    strArray[0] = strArray[0].replace(/^([^/:]+):\/*/, "$1://");
  }
  for (let i = 0; i < strArray.length; i++) {
    let component = strArray[i];
    if (typeof component !== "string") {
      throw new TypeError("Url must be a string. Received " + component);
    }
    if (i > 0) {
      component = component.replace(/^[\/]+/, "");
    }
    if (i < strArray.length - 1) {
      component = component.replace(/[\/]+$/, "");
    } else {
      component = component.replace(/[\/]+$/, "/");
    }
    if (component === "") {
      continue;
    }
    resultArray.push(component);
  }
  let str = "";
  for (let i = 0; i < resultArray.length; i++) {
    const part = resultArray[i];
    if (i === 0) {
      str += part;
      continue;
    }
    const prevPart = resultArray[i - 1];
    if (prevPart && prevPart.endsWith("?") || prevPart.endsWith("#")) {
      str += part;
      continue;
    }
    str += "/" + part;
  }
  str = str.replace(/\/(\?|&|#[^!])/g, "$1");
  const [beforeHash, afterHash] = str.split("#");
  const parts = beforeHash.split(/(?:\?|&)+/).filter(Boolean);
  str = parts.shift() + (parts.length > 0 ? "?" : "") + parts.join("&") + (afterHash && afterHash.length > 0 ? "#" + afterHash : "");
  return str;
}
function urlJoin(...args) {
  const parts = Array.from(Array.isArray(args[0]) ? args[0] : args);
  return normalize(parts);
}
const ensureWritableWallet = (walletClient, functionName) => {
  if (!walletClient) {
    throw new Error(
      `Wallet client is required for write method "${functionName}". Provide walletClient in SDK config.`
    );
  }
  if (!walletClient.account) {
    throw new Error(
      `Wallet client account is required for write method "${functionName}".`
    );
  }
  return walletClient;
};
const createWriter = ({
  abi,
  publicClient,
  walletClient,
  contractAddress,
  eventSources = [{ abi, address: contractAddress }]
}) => {
  const writeFnsMainnet = abi.filter(
    (item) => item.type === "function" && (item.stateMutability === "nonpayable" || item.stateMutability === "payable")
  );
  return Object.fromEntries(
    writeFnsMainnet.map((fn) => {
      const getWriteArgs = (params) => {
        if (fn.inputs.length === 0) {
          return void 0;
        }
        return paramsToArray({
          params: params ?? {},
          abiFunction: fn
        });
      };
      const simulate = async (options = {}) => {
        const writableWallet = ensureWritableWallet(walletClient, fn.name);
        return publicClient.simulateContract({
          ...options,
          address: contractAddress,
          abi,
          functionName: fn.name,
          args: getWriteArgs(options.args),
          account: writableWallet.account
        });
      };
      const getTransactionData = (params) => {
        return encodeFunctionData({
          abi,
          functionName: fn.name,
          args: getWriteArgs(params)
        });
      };
      const func = async (options = {}) => {
        const writableWallet = ensureWritableWallet(walletClient, fn.name);
        const { request } = await simulate(options);
        const hash = await writableWallet.writeContract(
          request
        );
        return {
          hash,
          wait: () => publicClient.waitForTransactionReceipt({ hash }).then((receipt) => ({
            ...receipt,
            events: receipt.logs.reduce(
              (acc, log) => {
                for (const eventSource of eventSources) {
                  if (!isAddressEqual(log.address, eventSource.address)) {
                    continue;
                  }
                  const [event] = tryCatch(
                    () => decodeEventLog({
                      abi: eventSource.abi,
                      data: log.data,
                      topics: log.topics
                    })
                  );
                  if (event) {
                    acc.push(event);
                    break;
                  }
                }
                return acc;
              },
              []
            )
          }))
        };
      };
      func.simulate = simulate;
      func.getTransactionData = getTransactionData;
      return [fn.name, func];
    })
  );
};
const createReader = ({
  abi,
  publicClient,
  contractAddress
}) => {
  const readFnsMainnet = abi.filter(
    (item) => item.type === "function" && (item.stateMutability === "view" || item.stateMutability === "pure")
  );
  return Object.fromEntries(
    readFnsMainnet.map((fn) => {
      const func = async (args) => {
        return await publicClient.readContract({
          abi,
          address: contractAddress,
          functionName: fn.name,
          args: paramsToArray({ params: args, abiFunction: fn })
        });
      };
      return [fn.name, func];
    })
  );
};
const checkOperatorDKGEnabled = (baseApi, dkgAddresses) => {
  return fetch(urlJoin(baseApi, `/operators/dkg_health_check`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      dkgAddresses
    })
  }).then(
    (res) => res.json()
  );
};
const getSSVAPI = (endpoint) => {
  return {
    checkOperatorDKGEnabled: checkOperatorDKGEnabled.bind(null, endpoint)
  };
};
const createQueries = (graphqlClient) => {
  return getQueries(graphqlClient);
};
const createSSVAPI = (endpoint) => {
  return getSSVAPI(endpoint);
};
const createBeaconAPI = (endpoint) => {
  return getBeaconAPI(endpoint);
};
const isNonNullObject = (value) => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};
const isConfig = (props) => {
  if (!isNonNullObject(props)) {
    return false;
  }
  return "publicClient" in props && isNonNullObject(props.publicClient) && "chain" in props && isNonNullObject(props.chain) && "api" in props && isNonNullObject(props.api) && "contractAddresses" in props && isNonNullObject(props.contractAddresses) && "contract" in props && isNonNullObject(props.contract) && "subgraph" in props && isNonNullObject(props.subgraph) && "rest" in props && isNonNullObject(props.rest) && "beacon" in props && isNonNullObject(props.beacon);
};
const createContractInteractions = ({
  walletClient,
  publicClient,
  addresses
}) => {
  return {
    ssv: {
      write: createWriter({
        abi: MainnetV4SetterABI,
        walletClient,
        publicClient,
        contractAddress: addresses.setter,
        eventSources: [
          {
            abi: MainnetV4SetterABI,
            address: addresses.setter
          },
          {
            abi: TokenABI,
            address: addresses.token
          }
        ]
      }),
      read: createReader({
        abi: MainnetV4GetterABI,
        publicClient,
        contractAddress: addresses.getter
      })
    },
    token: {
      read: createReader({
        abi: TokenABI,
        publicClient,
        contractAddress: addresses.token
      }),
      write: createWriter({
        abi: TokenABI,
        walletClient,
        publicClient,
        contractAddress: addresses.token,
        eventSources: [
          {
            abi: TokenABI,
            address: addresses.token
          }
        ]
      })
    }
  };
};
const createConfig = (props) => {
  const { walletClient, publicClient, extendedConfig } = configArgsSchema.parse(props);
  const hasAPIKey = Boolean(extendedConfig?.subgraph?.apiKey);
  const chainId = publicClient.chain.id;
  const chainContracts = contracts[chainId];
  const addresses = {
    setter: extendedConfig?.contracts?.setter || chainContracts.setter,
    getter: extendedConfig?.contracts?.getter || chainContracts.getter,
    token: extendedConfig?.contracts?.token || chainContracts.token
  };
  const contract = createContractInteractions({
    walletClient,
    publicClient,
    addresses
  });
  const graphEndpoint = extendedConfig?.subgraph?.endpoint || (hasAPIKey ? paid_graph_endpoints[chainId] : graph_endpoints[chainId]);
  const restEndpoint = extendedConfig?.rest?.endpoint || rest_endpoints[chainId];
  const beaconEndpoint = extendedConfig?.beacon?.endpoint;
  const graphQLClient = new GraphQLClient(
    graphEndpoint,
    hasAPIKey ? {
      headers: {
        Authorization: `Bearer ${extendedConfig?.subgraph?.apiKey}`
      }
    } : void 0
  );
  return {
    publicClient,
    walletClient,
    chain: publicClient.chain,
    api: {
      ...createQueries(graphQLClient),
      ...createSSVAPI(restEndpoint),
      ...createBeaconAPI(beaconEndpoint)
    },
    subgraph: {
      client: graphQLClient,
      endpoint: graphEndpoint
    },
    rest: {
      endpoint: restEndpoint
    },
    beacon: {
      endpoint: beaconEndpoint
    },
    contractAddresses: addresses,
    contract
  };
};
const deposit = async (config, { args: { id, amount }, ...writeOptions }) => {
  const { cluster } = await config.api.getCluster({ id });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  const snapshot = toSolidityCluster(cluster);
  return config.contract.ssv.write.deposit({
    value: amount,
    args: {
      cluster: snapshot,
      clusterOwner: cluster.owner.id,
      operatorIds: cluster.operatorIds.map(BigInt)
    },
    ...writeOptions
  });
};
const exitValidators = async (config, { args: { publicKeys, operatorIds }, ...writeOptions }) => {
  if (publicKeys.length === 1) {
    return config.contract.ssv.write.exitValidator({
      args: {
        publicKey: publicKeys[0],
        operatorIds: [operatorIds[0]]
      },
      ...writeOptions
    });
  }
  return config.contract.ssv.write.bulkExitValidator({
    args: {
      publicKeys,
      operatorIds
    },
    ...writeOptions
  });
};
const liquidateCluster = async (config, { args: { id }, ...writeOptions }) => {
  const { cluster } = await config.api.getCluster({ id });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  return config.contract.ssv.write.liquidate({
    args: {
      cluster: toSolidityCluster(cluster),
      clusterOwner: cluster.owner.id,
      operatorIds: cluster.operatorIds.map(BigInt)
    },
    ...writeOptions
  });
};
const liquidateSSV = async (config, { args: { id }, ...writeOptions }) => {
  const { cluster } = await config.api.getCluster({ id });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  return config.contract.ssv.write.liquidateSSV({
    args: {
      clusterOwner: cluster.owner.id,
      operatorIds: cluster.operatorIds.map(BigInt),
      cluster: toSolidityCluster(cluster)
    },
    ...writeOptions
  });
};
const migrateClusterToETH = async (config, { args: { id, amount }, ...writeOptions }) => {
  const { cluster } = await config.api.getCluster({ id });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  return config.contract.ssv.write.migrateClusterToETH({
    value: amount,
    args: {
      operatorIds: cluster.operatorIds.map(BigInt),
      cluster: toSolidityCluster(cluster)
    },
    ...writeOptions
  });
};
const reactivateCluster = async (config, { args: { id, amount }, ...writeOptions }) => {
  const { cluster } = await config.api.getCluster({ id });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  return config.contract.ssv.write.reactivate({
    value: amount,
    args: {
      cluster: toSolidityCluster(cluster),
      operatorIds: cluster.operatorIds.map(BigInt)
    },
    ...writeOptions
  });
};
class UnverifiableEventError extends Error {
}
const unverifiable = (reason) => new UnverifiableEventError(reason);
const settle = (promise) => promise.then(
  (value) => ({ ok: true, value }),
  (error) => ({ ok: false, error })
);
const isPoPEventShares = (shares, operatorCount) => {
  if (typeof shares !== "string" || typeof operatorCount !== "number") {
    return false;
  }
  try {
    return parseSharesData(decodeSharesHex(shares), operatorCount).layout === "pop";
  } catch {
    return false;
  }
};
const sameAddress = (a, b2) => typeof a === "string" && typeof b2 === "string" && a.toLowerCase() === b2.toLowerCase();
const sameHex = (a, b2) => typeof a === "string" && typeof b2 === "string" && a.toLowerCase() === b2.toLowerCase();
const instanceDomain = (config) => {
  const chainId = config.chain?.id;
  const setter = config.contractAddresses?.setter;
  if (typeof chainId !== "number" || !Number.isSafeInteger(chainId) || chainId < 1 || typeof setter !== "string" || !isAddress(setter, { strict: false })) {
    throw unverifiable(
      "the instance chain ID or SSV contract address is incomplete"
    );
  }
  return { chainId, contractAddress: getAddress(setter) };
};
const decodeValidatorAdded = (log) => {
  try {
    const event = decodeEventLog({
      abi: MainnetV4SetterABI,
      data: log.data,
      topics: log.topics
    });
    return event.eventName === "ValidatorAdded" ? event.args : void 0;
  } catch {
    return void 0;
  }
};
const ownerReceiptLogs = (receipt, owner, setter) => (receipt.logs ?? []).map((log) => ({ log, args: decodeValidatorAdded(log) })).filter(
  ({ log, args }) => args !== void 0 && sameAddress(log.address, setter) && sameAddress(args.owner, owner)
);
const receiptHasPoPOwnerLog = (receipt, owner, setter) => ownerReceiptLogs(receipt, owner, setter).some(
  ({ args }) => isPoPEventShares(args.shares, args.operatorIds?.length)
);
const sameLog = (a, b2) => sameAddress(a.address, b2.address) && sameHex(a.data, b2.data) && sameHex(a.blockHash, b2.blockHash) && sameHex(a.transactionHash, b2.transactionHash) && a.topics.length === b2.topics.length && a.topics.every((topic, i) => sameHex(topic, b2.topics[i]));
const canonicalOwnerLogs = (requestedHash, receipt, response, owner, setter) => {
  const { blockHash, blockNumber, transactionHash } = receipt;
  if (typeof blockHash !== "string" || typeof blockNumber !== "bigint" || typeof transactionHash !== "string") {
    throw unverifiable(
      "the receipt lacks its block hash, block number or transaction hash (unproven provenance)"
    );
  }
  if (!sameHex(transactionHash, requestedHash)) {
    throw unverifiable(
      `the receipt names transaction ${transactionHash}, not the requested ${requestedHash} (unproven provenance)`
    );
  }
  if (receipt.status !== "success") {
    throw unverifiable(
      `the receipt status is ${String(receipt.status)}, not success (reverted or unknown)`
    );
  }
  const byIndex = /* @__PURE__ */ new Map();
  for (const log of response) {
    if (!sameAddress(log?.address, setter)) continue;
    const args = log.args;
    if (!args || typeof args.owner !== "string") {
      throw unverifiable(
        "a ValidatorAdded log in the block response has incomplete event data (unproven provenance)"
      );
    }
    if (!sameAddress(args.owner, owner)) continue;
    if (log.removed === true) {
      throw unverifiable(
        `the block log response holds a removed log at index ${String(log.logIndex)}`
      );
    }
    if (typeof log.logIndex !== "number" || typeof log.transactionHash !== "string" || typeof log.blockHash !== "string" || log.blockNumber === null || log.blockNumber === void 0) {
      throw unverifiable(
        "a log in the block response lacks its index, transaction hash or block (unproven provenance)"
      );
    }
    if (!sameHex(log.blockHash, blockHash) || BigInt(log.blockNumber) !== blockNumber) {
      throw unverifiable(
        `a log in the block response belongs to block ${log.blockHash} at height ${String(log.blockNumber)}, not the receipt block ${blockHash}`
      );
    }
    if (!Array.isArray(args.operatorIds) || typeof args.publicKey !== "string" || typeof args.shares !== "string") {
      throw unverifiable(
        `the log at index ${log.logIndex} has incomplete event data (unproven provenance)`
      );
    }
    const seen = byIndex.get(log.logIndex);
    if (!seen) {
      byIndex.set(log.logIndex, log);
    } else if (!sameLog(seen, log)) {
      throw unverifiable(
        `the block log response holds conflicting logs at index ${log.logIndex}`
      );
    }
  }
  const receiptLogs = ownerReceiptLogs(receipt, owner, setter);
  for (const { log } of receiptLogs) {
    if (log.removed === true) {
      throw unverifiable(
        `the receipt holds a removed log at index ${String(log.logIndex)}`
      );
    }
    if (typeof log.logIndex !== "number" || typeof log.transactionHash !== "string" || typeof log.blockHash !== "string" || typeof log.blockNumber !== "bigint") {
      throw unverifiable(
        "a receipt log lacks its index, transaction hash or block (unproven provenance)"
      );
    }
    if (!sameHex(log.transactionHash, transactionHash) || !sameHex(log.blockHash, blockHash) || log.blockNumber !== blockNumber) {
      throw unverifiable(
        `the receipt log at index ${log.logIndex} belongs to transaction ${log.transactionHash} in block ${log.blockHash} at height ${log.blockNumber}, not the receipt transaction ${transactionHash} in block ${blockHash} at height ${blockNumber} (unproven provenance)`
      );
    }
    const match = byIndex.get(log.logIndex);
    if (!match) {
      throw unverifiable(
        `the receipt log at index ${log.logIndex} is missing from the block log response`
      );
    }
    if (!sameLog(match, log)) {
      throw unverifiable(
        `the block log response conflicts with the receipt log at index ${log.logIndex}`
      );
    }
  }
  for (const log of byIndex.values()) {
    if (sameHex(log.transactionHash, transactionHash) && !receiptLogs.some(({ log: r }) => r.logIndex === log.logIndex)) {
      throw unverifiable(
        `the block log response holds a log of this transaction at index ${log.logIndex} that the receipt lacks (conflict)`
      );
    }
  }
  return [...byIndex.values()].sort((a, b2) => a.logIndex - b2.logIndex);
};
const ownerNonceBeforeBlock = async (config, owner, blockNumber, historical) => {
  const prior = Number(blockNumber) - 1;
  if (!Number.isSafeInteger(prior) || prior < 0) {
    throw unverifiable(`no owner nonce exists before block ${blockNumber}`);
  }
  if (!historical.ok) {
    throw unverifiable(`the owner nonce query at block ${prior} failed`);
  }
  const nonce = historical.value?.nonce;
  if (typeof nonce !== "number" || !Number.isSafeInteger(nonce) || nonce < 0) {
    throw unverifiable(`the owner nonce at block ${prior} is missing`);
  }
  let head;
  try {
    head = (await config.api.getOwnerNonce({ owner }))?.blockNumber;
  } catch {
    throw unverifiable(
      "the subgraph indexed head could not be read, so the owner nonce is not proven"
    );
  }
  if (typeof head !== "number" || !Number.isSafeInteger(head)) {
    throw unverifiable("the subgraph indexed head is unknown");
  }
  if (head < prior) {
    throw unverifiable(
      `the subgraph indexed head ${head} is behind block ${prior}, so its owner nonce is not proven`
    );
  }
  return nonce;
};
const fetchOwnerBlockLogs = (config, owner, blockNumber) => config.publicClient.getContractEvents({
  abi: MainnetV4SetterABI,
  address: config.contractAddresses.setter,
  eventName: "ValidatorAdded",
  args: {
    owner
  },
  fromBlock: blockNumber,
  toBlock: blockNumber
});
const UINT64_MAX = (1n << 64n) - 1n;
const PUBLIC_KEY_HEX = /^0x[0-9a-fA-F]{96}$/;
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isSet = (value) => value !== null && value !== void 0;
const entryError = (index, detail) => new Error(`Keyshares entry ${index} ${detail}`);
const isOperatorId = (id) => typeof id === "number" && Number.isSafeInteger(id) && id >= 1 || typeof id === "bigint" && id >= 1n && id <= UINT64_MAX;
const sameOwner = (recorded, effective) => isAddress(recorded, { strict: false }) && isAddress(effective, { strict: false }) && getAddress(recorded) === getAddress(effective);
const metadataError = (index, detail) => new ShareMetadataError(
  `Invalid share registration metadata: keyshares entry ${index} ${detail}`
);
const sameMetadata = (a, b2) => a.ownerAddress === b2.ownerAddress && a.ownerNonce === b2.ownerNonce && a.chainId === b2.chainId && a.contractAddress === b2.contractAddress;
const assertDataAgrees = (data, snapshot, index) => {
  if (isSet(data.publicKey) && String(data.publicKey).toLowerCase() !== snapshot.context.validatorPublicKey) {
    throw metadataError(index, "data.publicKey differs from payload.publicKey");
  }
  if (Array.isArray(data.operators)) {
    const ids = data.operators.map(
      (o) => isRecord(o) ? o.id : void 0
    );
    const expected = snapshot.context.operatorIds;
    if (ids.length !== expected.length || ids.some((id, i) => !isOperatorId(id) || BigInt(id) !== expected[i])) {
      throw metadataError(
        index,
        "data.operators differ from payload.operatorIds"
      );
    }
  }
};
const metadataOf = (entry, isItem, index) => {
  if (!isItem) return snapshotPayload(entry);
  const { data, payload } = entry;
  const fromData = snapshotItem(entry);
  if (!fromData && (isSet(data.ownerAddress) || isSet(data.ownerNonce))) {
    throw metadataError(
      index,
      "records an owner or nonce but no chainId and contractAddress; a PoP-layout item must record all four"
    );
  }
  const fromPayload = snapshotPayload(payload);
  if (!fromPayload) return fromData;
  if (fromData) {
    if (!sameMetadata(fromData.metadata, fromPayload.metadata)) {
      throw metadataError(
        index,
        "payload.registration differs from the owner, nonce, chainId and contractAddress recorded in data"
      );
    }
    return fromData;
  }
  assertDataAgrees(data, fromPayload, index);
  return fromPayload;
};
const preflightRegistration = (config, input, ownerAddress) => {
  const keyshares = ownedInput(input);
  const network = resolveShareNetworkByInstance(
    config?.chain?.id,
    config?.contractAddresses?.setter
  );
  if (!Array.isArray(keyshares) || keyshares.length === 0) {
    throw new Error(
      "No keyshares to register: pass at least one keyshares item or payload"
    );
  }
  const entries = keyshares.map((entry) => {
    const isItem = isKeySharesItem(entry);
    return {
      entry,
      isItem,
      payload: isItem ? entry.payload : entry
    };
  });
  const first = entries[0].payload;
  const firstIds = isRecord(first) ? first.operatorIds : void 0;
  const clusterSize = Array.isArray(firstIds) ? firstIds.length : 0;
  const limit = registerValidatorsByClusterSizeLimits[clusterSize];
  if (!limit) {
    throw new Error(
      `Invalid number of operators in keyshares: ${clusterSize}, should be one of: ${Object.keys(registerValidatorsByClusterSizeLimits).join(", ")}`
    );
  }
  if (entries.length > limit) {
    throw new Error(
      `You can't register more than ${limit} validators in a single transaction`
    );
  }
  entries.forEach(({ entry, isItem, payload }, index) => {
    const layout = isItem ? itemLayout(entry) : payloadLayout(payload);
    if (layout === "legacy") {
      throw entryError(
        index,
        "is in the legacy layout: legacy keyshares cannot be registered with this SDK version; use @ssv-labs/ssv-sdk 1.1.1 to register them"
      );
    }
    if (layout !== "pop") {
      throw entryError(
        index,
        "shares data fit neither the legacy nor the PoP layout for its operator count"
      );
    }
  });
  const operatorIds = firstIds;
  entries.forEach(({ payload }, index) => {
    const p = payload;
    if (typeof p.publicKey !== "string" || !PUBLIC_KEY_HEX.test(p.publicKey)) {
      throw entryError(index, "publicKey is not a 48-byte 0x hex string");
    }
    const ids = p.operatorIds;
    if (!ids.every(isOperatorId)) {
      throw entryError(
        index,
        "has an invalid operator ID: operator IDs must be positive safe integers or uint64 bigints"
      );
    }
    if (ids.some((id, i) => i > 0 && BigInt(id) <= BigInt(ids[i - 1]))) {
      throw entryError(index, "operator IDs must be strictly ascending");
    }
    if (ids.length !== operatorIds.length || ids.some((id, i) => BigInt(id) !== BigInt(operatorIds[i]))) {
      throw entryError(index, "operator IDs differ from keyshares entry 0");
    }
  });
  const checked = entries.map(({ entry, isItem, payload }, index) => {
    const snapshot = metadataOf(entry, isItem, index);
    if (snapshot) {
      const { metadata } = snapshot;
      if (metadata.chainId !== network.chainId || getAddress(metadata.contractAddress) !== getAddress(network.contractAddress)) {
        throw entryError(
          index,
          `was signed for chain ${metadata.chainId} and contract ${getAddress(metadata.contractAddress)}, but this instance registers on chain ${network.chainId} with contract ${network.contractAddress}`
        );
      }
      if (!sameOwner(metadata.ownerAddress, ownerAddress)) {
        throw entryError(
          index,
          `was signed for owner ${getAddress(metadata.ownerAddress)}, not the registering owner ${String(ownerAddress)}`
        );
      }
    }
    const p = payload;
    return {
      snapshot,
      publicKey: snapshot ? snapshot.context.validatorPublicKey : p.publicKey,
      sharesData: snapshot ? bytesToHex(snapshot.sharesData) : p.sharesData
    };
  });
  const outbound = Object.freeze({
    ownerAddress,
    operatorIds: Object.freeze([...operatorIds]),
    publicKeys: Object.freeze(checked.map((c2) => c2.publicKey)),
    sharesData: Object.freeze(checked.map((c2) => c2.sharesData))
  });
  return (async () => {
    for (const { snapshot } of checked) {
      if (snapshot) await verifySharePoP(snapshot.sharesData, snapshot.context);
    }
    return outbound;
  })();
};
const lookupCluster = async (config, batch) => {
  const clusterId = createClusterId(
    batch.ownerAddress,
    batch.operatorIds
  );
  const { cluster } = await config.api.getCluster({
    id: clusterId
  });
  return cluster ? toSolidityCluster(cluster) : createEmptyCluster();
};
const registerValidators = async (config, {
  args: { keyshares, depositAmount = 0n },
  ...writeOptions
}) => {
  const ownerAddress = config.walletClient?.account?.address;
  if (!ownerAddress) {
    throw new Error(
      "walletClient with account is required for write operations"
    );
  }
  const batch = await preflightRegistration(config, keyshares, ownerAddress);
  const snapshot = await lookupCluster(config, batch);
  const operatorIds = batch.operatorIds.map(BigInt);
  if (batch.publicKeys.length === 1) {
    return config.contract.ssv.write.registerValidator({
      value: depositAmount,
      args: {
        cluster: snapshot,
        operatorIds,
        publicKey: batch.publicKeys[0],
        sharesData: batch.sharesData[0]
      },
      ...writeOptions
    });
  }
  return config.contract.ssv.write.bulkRegisterValidator({
    value: depositAmount,
    args: {
      cluster: snapshot,
      operatorIds,
      publicKeys: [...batch.publicKeys],
      sharesData: [...batch.sharesData]
    },
    ...writeOptions
  });
};
const registerValidatorsRawData = async (config, { args: { keyshares, ownerAddress } }) => {
  const resolvedOwnerAddress = ownerAddress ?? config.walletClient?.account?.address;
  if (!resolvedOwnerAddress) {
    throw new Error(
      "ownerAddress is required when walletClient.account.address is not available"
    );
  }
  const batch = await preflightRegistration(
    config,
    keyshares,
    resolvedOwnerAddress
  );
  const snapshot = await lookupCluster(config, batch);
  const operatorIds = batch.operatorIds.map(BigInt);
  if (batch.publicKeys.length === 1) {
    return config.contract.ssv.write.registerValidator.getTransactionData({
      cluster: snapshot,
      operatorIds,
      publicKey: batch.publicKeys[0],
      sharesData: batch.sharesData[0]
    });
  }
  return config.contract.ssv.write.bulkRegisterValidator.getTransactionData({
    cluster: snapshot,
    operatorIds,
    publicKeys: [...batch.publicKeys],
    sharesData: [...batch.sharesData]
  });
};
const ssvKeys = new SSVKeys();
const validateSharesPostRegistration = async (config, args) => {
  const ownerAddress = args.ownerAddress ?? config.walletClient?.account?.address;
  if (!ownerAddress) {
    throw new Error(
      "ownerAddress is required when walletClient.account.address is not available"
    );
  }
  const receipt = await config.publicClient.waitForTransactionReceipt({
    hash: args.txHash
  });
  const historical = await settle(
    config.api.getOwnerNonce({
      owner: ownerAddress,
      block: Number(receipt.blockNumber) - 1
    })
  );
  const legacyOwnerNonce = () => {
    if (!historical.ok) throw historical.error;
    const ownerNonce = historical.value?.nonce;
    if (isUndefined(ownerNonce)) {
      throw new Error("Could not fetch owner nonce");
    }
    return ownerNonce;
  };
  const setter = config.contractAddresses?.setter;
  const receiptPoP = typeof setter === "string" && receiptHasPoPOwnerLog(
    receipt,
    ownerAddress,
    setter
  );
  const unverifiableReport = (reason) => ({
    isValid: false,
    status: "unverifiable",
    reason,
    validations: [],
    invalids: [],
    ownerNonceAtBlock: void 0,
    block: Number(receipt.blockNumber)
  });
  let validatorAddedEvents;
  try {
    validatorAddedEvents = await fetchOwnerBlockLogs(
      config,
      ownerAddress,
      receipt.blockNumber
    );
  } catch (e) {
    if (receiptPoP) return unverifiableReport("the block log request failed");
    legacyOwnerNonce();
    throw e;
  }
  const popBearing = receiptPoP || validatorAddedEvents.some(
    (e) => isPoPEventShares(e.args?.shares, e.args?.operatorIds?.length)
  );
  if (!popBearing) {
    const ownerNonce = legacyOwnerNonce();
    if (!validatorAddedEvents.length) {
      throw new Error("No ValidatorAdded events found in the receipt");
    }
    const validations = [];
    for (const [index, e] of validatorAddedEvents.entries()) {
      validations.push({
        event: e,
        validation: await ssvKeys.validateSharesPostRegistration({
          blockNumber: Number(receipt.blockNumber),
          operatorsCount: e.args.operatorIds.length,
          isAccountExists: false,
          ownerAddress,
          ownerNonce: ownerNonce + index,
          shares: e.args.shares,
          validatorPublicKey: e.args.publicKey
        })
      });
    }
    const isValid = validations.every((r) => r.validation.isValid);
    const invalids = validations.filter((r) => !r.validation.isValid);
    return {
      isValid,
      validations,
      invalids,
      ownerNonceAtBlock: ownerNonce,
      block: Number(receipt.blockNumber)
    };
  }
  try {
    const domain = instanceDomain(config);
    const events = canonicalOwnerLogs(
      args.txHash,
      receipt,
      validatorAddedEvents,
      ownerAddress,
      domain.contractAddress
    );
    if (!events.length) {
      throw new Error("No ValidatorAdded events found in the receipt");
    }
    const priorNonce = await ownerNonceBeforeBlock(
      config,
      ownerAddress,
      receipt.blockNumber,
      historical
    );
    const validations = [];
    for (const [position, e] of events.entries()) {
      const operatorIds = [...e.args.operatorIds];
      validations.push({
        event: e,
        validation: await validateRegisteredShares(
          {
            blockNumber: Number(receipt.blockNumber),
            operatorsCount: operatorIds.length,
            isAccountExists: false,
            ownerAddress,
            ownerNonce: priorNonce + position,
            shares: e.args.shares,
            validatorPublicKey: e.args.publicKey
          },
          () => ({ operatorIds, domain })
        )
      });
    }
    const isValid = validations.every((r) => r.validation.isValid);
    const invalids = validations.filter((r) => !r.validation.isValid);
    return {
      isValid,
      status: isValid ? "verified" : "invalid",
      validations,
      invalids,
      ownerNonceAtBlock: priorNonce,
      block: Number(receipt.blockNumber)
    };
  } catch (e) {
    if (e instanceof UnverifiableEventError) {
      return unverifiableReport(e.message);
    }
    throw e;
  }
};
const removeValidators = async (config, { args: { id, publicKeys }, ...writeOptions }) => {
  const { cluster } = await config.api.getCluster({ id });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  if (publicKeys.length === 1) {
    return config.contract.ssv.write.removeValidator({
      args: {
        cluster: toSolidityCluster(cluster),
        publicKey: publicKeys[0],
        operatorIds: cluster.operatorIds.map(BigInt)
      },
      ...writeOptions
    });
  }
  return config.contract.ssv.write.bulkRemoveValidator({
    args: {
      cluster: toSolidityCluster(cluster),
      publicKeys,
      operatorIds: cluster.operatorIds.map(BigInt)
    },
    ...writeOptions
  });
};
const setFeeRecipient = async (config, { args: { recipient }, ...writeOptions }) => {
  return config.contract.ssv.write.setFeeRecipientAddress({
    args: {
      recipientAddress: recipient
    },
    ...writeOptions
  });
};
const withdraw$1 = async (config, { args: { id, amount }, ...writeOptions }) => {
  const { cluster } = await config.api.getCluster({ id });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  return config.contract.ssv.write.withdraw({
    args: {
      amount,
      cluster: toSolidityCluster(cluster),
      operatorIds: cluster.operatorIds.map(BigInt)
    },
    ...writeOptions
  });
};
const createClusterManager = (config) => ({
  deposit: deposit.bind(null, config),
  withdraw: withdraw$1.bind(null, config),
  liquidate: liquidateCluster.bind(null, config),
  liquidateSSV: liquidateSSV.bind(null, config),
  reactivate: reactivateCluster.bind(null, config),
  migrateClusterToETH: migrateClusterToETH.bind(
    null,
    config
  ),
  removeValidators: removeValidators.bind(null, config),
  setFeeRecipient: setFeeRecipient.bind(null, config),
  exitValidators: exitValidators.bind(null, config),
  registerValidators: registerValidators.bind(null, config),
  registerValidatorsRawData: registerValidatorsRawData.bind(
    null,
    config
  ),
  validateSharesPostRegistration: validateSharesPostRegistration.bind(
    null,
    config
  )
});
const commitRoot = async (config, { args: { merkleRoot, blockNum }, ...writeOptions }) => {
  return config.contract.ssv.write.commitRoot({
    args: {
      merkleRoot,
      blockNum
    },
    ...writeOptions
  });
};
const updateNetworkFeeSSV = async (config, { args: { fee }, ...writeOptions }) => {
  return config.contract.ssv.write.updateNetworkFeeSSV({
    args: {
      fee
    },
    ...writeOptions
  });
};
const withdrawNetworkSSVEarnings = async (config, { args: { amount }, ...writeOptions }) => {
  return config.contract.ssv.write.withdrawNetworkSSVEarnings({
    args: {
      amount
    },
    ...writeOptions
  });
};
const createDaoManager = (config) => ({
  commitRoot: commitRoot.bind(null, config),
  updateNetworkFeeSSV: updateNetworkFeeSSV.bind(
    null,
    config
  ),
  withdrawNetworkSSVEarnings: withdrawNetworkSSVEarnings.bind(
    null,
    config
  )
});
const withdraw = async (config, { args: { operatorId, amount }, ...writeOptions }) => {
  const balance = await config.contract.ssv.read.getOperatorEarnings({
    id: BigInt(operatorId)
  });
  const isWithdrawingAll = amount >= balance;
  if (isWithdrawingAll) {
    return config.contract.ssv.write.withdrawAllOperatorEarnings({
      args: {
        operatorId: BigInt(operatorId)
      },
      ...writeOptions
    });
  }
  return config.contract.ssv.write.withdrawOperatorEarnings({
    args: {
      operatorId: BigInt(operatorId),
      amount
    },
    ...writeOptions
  });
};
const withdrawOperatorEarningsSSV = async (config, {
  args: { operatorId, amount },
  ...writeOptions
}) => {
  const balance = await config.contract.ssv.read.getOperatorEarningsSSV({
    id: BigInt(operatorId)
  });
  const isWithdrawingAll = amount >= balance;
  if (isWithdrawingAll) {
    return config.contract.ssv.write.withdrawAllOperatorEarningsSSV({
      args: {
        operatorId: BigInt(operatorId)
      },
      ...writeOptions
    });
  }
  return config.contract.ssv.write.withdrawOperatorEarningsSSV({
    args: {
      operatorId: BigInt(operatorId),
      amount
    },
    ...writeOptions
  });
};
const withdrawAllOperatorEarningsSSV = async (config, { args: { operatorId }, ...writeOptions }) => {
  return config.contract.ssv.write.withdrawAllOperatorEarningsSSV({
    args: {
      operatorId: BigInt(operatorId)
    },
    ...writeOptions
  });
};
const withdrawAllVersionOperatorEarnings = async (config, {
  args: { operatorId },
  ...writeOptions
}) => {
  return config.contract.ssv.write.withdrawAllVersionOperatorEarnings({
    args: {
      operatorId: BigInt(operatorId)
    },
    ...writeOptions
  });
};
const registerOperator = async (config, {
  args: { isPrivate, yearlyFee, publicKey },
  ...writeOptions
}) => {
  return config.contract.ssv.write.registerOperator({
    args: {
      publicKey: encodeAbiParameters(parseAbiParameters("string"), [publicKey]),
      fee: roundOperatorFee(
        yearlyFee / globals.BLOCKS_PER_YEAR,
        globals.ETH_DEDUCTED_DIGITS
      ),
      setPrivate: isPrivate
    },
    ...writeOptions
  });
};
const setOperatorWhitelists = async (config, {
  args: { operatorIds, contractAddress },
  ...writeOptions
}) => {
  const isWhitelistingContract = await config.contract.ssv.read.isWhitelistingContract({
    contractAddress
  });
  if (!isWhitelistingContract) {
    throw new Error("The provided contract is not whitelisting contract");
  }
  return config.contract.ssv.write.setOperatorsWhitelists({
    args: {
      operatorIds: operatorIds.map(BigInt),
      whitelistAddresses: [contractAddress]
    },
    ...writeOptions
  });
};
const canAccountUseOperator = async (config, operator, account) => {
  if (!operator) return false;
  if (!operator.isPrivate) return true;
  const isWhitelisted = operator.whitelisted.some(
    (addr) => isAddressEqual(addr, account)
  );
  if (isWhitelisted) return true;
  const hasExternalContract = Boolean(
    operator.whitelistedContract && operator.whitelistedContract !== zeroAddress
  );
  if (!hasExternalContract) return false;
  return config.contract.ssv.read.isAddressWhitelistedInWhitelistingContract({
    addressToCheck: account,
    operatorId: BigInt(operator.id),
    whitelistingContract: operator.whitelistedContract
  });
};
const createOperatorManager = (config) => ({
  registerOperator: registerOperator.bind(null, config),
  removeOperator: config.contract.ssv.write.removeOperator,
  withdraw: withdraw.bind(null, config),
  withdrawOperatorEarningsSSV: withdrawOperatorEarningsSSV.bind(
    null,
    config
  ),
  withdrawAllOperatorEarningsSSV: withdrawAllOperatorEarningsSSV.bind(
    null,
    config
  ),
  withdrawAllVersionOperatorEarnings: withdrawAllVersionOperatorEarnings.bind(
    null,
    config
  ),
  setOperatorWhitelists: config.contract.ssv.write.setOperatorsWhitelists,
  removeOperatorWhitelists: config.contract.ssv.write.removeOperatorsWhitelists,
  setOperatorsPrivate: config.contract.ssv.write.setOperatorsPrivateUnchecked,
  setOperatorsPublic: config.contract.ssv.write.setOperatorsPublicUnchecked,
  setOperatorWhitelistingContract: setOperatorWhitelists.bind(
    null,
    config
  ),
  removeOperatorWhitelistingContract: config.contract.ssv.write.removeOperatorsWhitelists,
  declareOperatorFee: config.contract.ssv.write.declareOperatorFee,
  executeOperatorFee: config.contract.ssv.write.executeOperatorFee,
  cancelDeclaredOperatorFee: config.contract.ssv.write.cancelDeclaredOperatorFee,
  reduceOperatorFee: config.contract.ssv.write.reduceOperatorFee
});
const getClusterBalance = async (config, { operatorIds, ownerAddress }) => {
  const resolvedOwnerAddress = ownerAddress ?? config.walletClient?.account?.address;
  if (!resolvedOwnerAddress) {
    throw new Error(
      "ownerAddress is required when walletClient.account.address is not available"
    );
  }
  const query = await config.api.getClusterBalance({
    daoAddress: config.contractAddresses.setter,
    operatorIds: operatorIds.map(String),
    clusterId: createClusterId(resolvedOwnerAddress, operatorIds)
  });
  if (!query.cluster || !query.daovalues) {
    throw new Error("Could not fetch cluster balance");
  }
  const isSsvCluster = query.cluster.feeAsset === ClusterFeeAssetTypes.SSV;
  const networkFee = BigInt(
    isSsvCluster ? query.daovalues.networkFeeSSV : query.daovalues.networkFee
  );
  const networkFeeIndex = BigInt(
    isSsvCluster ? query.daovalues.networkFeeIndexSSV : query.daovalues.networkFeeIndex
  );
  const networkFeeIndexBlockNumber = BigInt(
    isSsvCluster ? query.daovalues.networkFeeIndexBlockNumberSSV : query.daovalues.networkFeeIndexBlockNumber
  );
  const minimumLiquidationCollateral = BigInt(
    isSsvCluster ? query.daovalues.minimumLiquidationCollateralSSV : query.daovalues.minimumLiquidationCollateral
  );
  const liquidationThreshold = BigInt(
    isSsvCluster ? query.daovalues.liquidationThresholdSSV : query.daovalues.liquidationThreshold
  );
  const scallingCoefficient = isSsvCluster ? globals.SSV_DEDUCTED_DIGITS : globals.ETH_DEDUCTED_DIGITS;
  const cumulativeNetworkFee = networkFeeIndex + (BigInt(query.blockNumber) - networkFeeIndexBlockNumber) * networkFee - BigInt(query.cluster.networkFeeIndex) * scallingCoefficient;
  const cumulativeOperatorFee = query.operators.reduce(
    (acc, operator) => {
      const fee = isSsvCluster ? operator.feeSSV : operator.fee;
      const feeIndex = isSsvCluster ? operator.feeIndexSSV : operator.feeIndex;
      const feeIndexBlockNumber = isSsvCluster ? operator.feeIndexBlockNumberSSV : operator.feeIndexBlockNumber;
      return acc + BigInt(feeIndex) + (BigInt(query.blockNumber) - BigInt(feeIndexBlockNumber)) * BigInt(fee);
    },
    -BigInt(query.cluster.index) * scallingCoefficient
  );
  const operatorsFee = query.operators.reduce(
    (acc, operator) => acc + BigInt(isSsvCluster ? operator.feeSSV : operator.fee),
    0n
  );
  const effectiveBalanceValidatorUnits = BigInt(query.cluster.effectiveBalance) * BigInt(globals.VUNITS_PRECISION) / 32n;
  const validatorUnits = effectiveBalanceValidatorUnits / BigInt(globals.VUNITS_PRECISION);
  const calculatedClusterBalance = BigInt(query.cluster.balance) - (cumulativeNetworkFee + cumulativeOperatorFee) * validatorUnits || 1n;
  const burnRate = (operatorsFee + networkFee) * validatorUnits || 1n;
  const LC = bigintMax(
    minimumLiquidationCollateral,
    burnRate * liquidationThreshold
  );
  const runway = calculatedClusterBalance - LC;
  const operationalRunway = runway / burnRate / globals.BLOCKS_PER_DAY;
  return {
    blockNumber: query.blockNumber,
    balance: calculatedClusterBalance,
    operationalRunway
  };
};
const isKeySharesPayload = (value) => {
  return !!value && typeof value === "object" && "sharesData" in value && "publicKey" in value && "operatorIds" in value;
};
const isKeySharesPayloadList = (value) => {
  return Array.isArray(value) && value.every(isKeySharesPayload);
};
const LEGACY_NOT_REGISTRABLE = "Legacy layout keyshares cannot be registered with this SDK version; use @ssv-labs/ssv-sdk 1.1.1 to register them";
const layoutError = (index) => new KeySharesFileError(
  `Keyshares entry ${index} shares data fit neither the legacy nor the PoP layout for its operator count`
);
const itemFromSnapshot = (snapshot) => {
  const { metadata, context } = snapshot;
  const item = new KeySharesItem();
  item.data.update({
    ownerAddress: metadata.ownerAddress,
    ownerNonce: metadata.ownerNonce,
    publicKey: context.validatorPublicKey,
    chainId: metadata.chainId,
    contractAddress: metadata.contractAddress
  });
  item.payload.update({
    publicKey: context.validatorPublicKey,
    operatorIds: context.operatorIds.map((id) => Number(id)),
    sharesData: bytesToHex(snapshot.sharesData)
  });
  return item;
};
const entriesFromPayloads = (payloads) => {
  const entries = payloads.map((payload, index) => {
    const layout = payloadLayout(payload);
    if (layout === "unknown") throw layoutError(index);
    const snapshot = layout === "pop" ? snapshotPayload(payload) : void 0;
    if (snapshot) {
      return { kind: "metadata", item: itemFromSnapshot(snapshot), snapshot };
    }
    const item = new KeySharesItem();
    item.payload.update(payload);
    return { kind: layout === "legacy" ? "legacy" : "bare", item };
  });
  ensureValidatorsUniqueness(entries.map(({ item }) => item));
  return entries;
};
const entriesFromItems = (items) => items.map((item, index) => {
  const layout = itemLayout(item);
  if (layout === "legacy" && !isPoPKeySharesItem(item)) {
    return { kind: "legacy", item };
  }
  if (layout !== "pop") throw layoutError(index);
  return { kind: "metadata", item, snapshot: preparePoPItem(item).snapshot };
});
const isKeySharesItemList = (value) => Array.isArray(value) && value.length > 0 && value.every(isKeySharesItem);
const verifyMetadataEntry = async (config, snapshot, account, index) => {
  const { metadata } = snapshot;
  const chainId = config.chain?.id;
  const setter = config.contractAddresses?.setter;
  if (chainId !== metadata.chainId || typeof setter !== "string" || setter.toLowerCase() !== metadata.contractAddress.toLowerCase()) {
    throw new KeySharesFileError(
      `Keyshares entry ${index} was signed for chain ${metadata.chainId} and contract ${metadata.contractAddress}, but this instance registers on chain ${String(chainId)} with contract ${String(setter)}`
    );
  }
  if (!isAddressEqual(metadata.ownerAddress, account)) {
    throw new KeySharesFileError(
      `Keyshares entry ${index} was signed for owner ${metadata.ownerAddress}, not the registering owner ${account}`
    );
  }
  await verifySharePoP(snapshot.sharesData, snapshot.context);
};
const validateSharesPreRegistration = async (config, args) => {
  const keyshares = typeof args.keyshares === "string" ? args.keyshares : ownedInput(args.keyshares);
  const operatorIds = ownedInput(args.operatorIds);
  const { ownerAddress } = args;
  const account = ownerAddress ?? config.walletClient?.account?.address;
  if (!account) {
    throw new Error(
      "ownerAddress is required when walletClient.account.address is not available"
    );
  }
  const { operators } = await config.api.getOperators({ operatorIds });
  if (operators.length !== operatorIds.length) {
    throw new KeysharesValidationError(
      KeysharesValidationErrors.OperatorDoesNotExist
    );
  }
  let entries;
  if (isKeySharesPayloadList(keyshares)) {
    entries = entriesFromPayloads(keyshares);
    const shareOperatorIds = validateConsistentOperatorIds(
      entries.map(({ item }) => item)
    );
    const sortedOperatorIds = sortNumbers(
      operators.map((operator) => Number(operator.id))
    );
    if (!isEqual(sortNumbers(shareOperatorIds), sortNumbers(sortedOperatorIds))) {
      throw new KeysharesValidationError(
        KeysharesValidationErrors.ClusterMismatch
      );
    }
  } else if (isKeySharesItem(keyshares) || isKeySharesItemList(keyshares)) {
    const items = Array.isArray(keyshares) ? [...keyshares] : [keyshares];
    await checkKeysharesItems({ account, operators, shares: items });
    entries = entriesFromItems(items);
  } else {
    entries = entriesFromItems(
      await validateKeysharesJSON({ account, operators, keyshares })
    );
  }
  for (const [index, entry] of entries.entries()) {
    if (entry.kind === "metadata") {
      await verifyMetadataEntry(config, entry.snapshot, account, index);
    }
  }
  const notRegistrable = entries.filter((entry) => entry.kind === "legacy").map(({ item }) => ({ item, reason: LEGACY_NOT_REGISTRABLE }));
  const registrable = entries.filter((entry) => entry.kind !== "legacy");
  const result = {
    available: [],
    registered: [],
    incorrect: [],
    /** Structurally accepted bare PoP entries, also listed in `available`. */
    unverified: [],
    notRegistrable
  };
  if (!registrable.length) return result;
  const statuses = await Promise.all(
    registrable.map((entry) => {
      return config.api.getValidator({ id: entry.item.data.publicKey }).then(({ validator }) => [entry, Boolean(validator)]);
    })
  );
  if (!notRegistrable.length && statuses.every(([, isRegistered]) => isRegistered)) {
    throw new Error("All validators are already registered");
  }
  const needsNonce = statuses.some(
    ([entry, isRegistered]) => entry.kind === "metadata" && !isRegistered
  );
  const nonce = needsNonce ? await config.api.getOwnerNonce({ owner: account }).then(({ nonce: nonce2 }) => {
    if (typeof nonce2 !== "number") {
      throw new Error("Failed to get owner nonce");
    }
    return nonce2;
  }) : null;
  let i = 0;
  for (const [entry, isRegistered] of statuses) {
    if (isRegistered) {
      result.registered.push(entry.item);
    } else if (entry.kind === "bare") {
      result.available.push(entry.item);
      result.unverified.push(entry.item);
    } else if (entry.kind === "metadata" && nonce + i === entry.snapshot.metadata.ownerNonce) {
      i++;
      result.available.push(entry.item);
    } else {
      result.incorrect.push(entry.item);
    }
  }
  const sharesWithStatuses = result;
  if (!sharesWithStatuses.available.length) {
    if (notRegistrable.length) return result;
    throw new Error(
      `No available keyshares to register. ${sharesWithStatuses.incorrect.length} keyshares have incorrect nonce and ${sharesWithStatuses.registered.length} are already registered`
    );
  }
  const limit = await config.contract.ssv.read.getValidatorsPerOperatorLimit();
  for (const operator of operators) {
    if (!await canAccountUseOperator(config, operator, account)) {
      throw new Error(
        `Operator ${operator.id} is private and the account is not whitelisted`
      );
    }
    if (Number(operator.validatorCount) + sharesWithStatuses.available.length > limit) {
      throw new Error(
        `Operator ${operator.id} has reached the limit of ${limit} validators`
      );
    }
  }
  return sharesWithStatuses;
};
const checkKeysharesItems = async ({
  account,
  operators,
  shares
}) => {
  ensureNoKeysharesErrors(shares);
  ensureValidatorsUniqueness(shares);
  validateConsistentOperatorPublicKeys(shares, operators);
  await Promise.all(
    shares.map(async (share, index) => {
      if (isPoPKeySharesItem(share)) {
        const { metadata } = preparePoPItem(share).snapshot;
        if (!isAddressEqual(metadata.ownerAddress, account)) {
          throw new KeySharesFileError(
            `Keyshares entry ${index} was signed for owner ${metadata.ownerAddress}, not the registering owner ${account}`
          );
        }
        return;
      }
      return share.validateSingleShares(share.payload.sharesData, {
        ownerAddress: account,
        ownerNonce: share.data.ownerNonce || 0,
        publicKey: share.data.publicKey || ""
      });
    })
  );
  const shareOperatorIds = validateConsistentOperatorIds(shares);
  const operatorIds = sortNumbers(
    operators.map((operator) => Number(operator.id))
  );
  if (!isEqual(sortNumbers(shareOperatorIds), sortNumbers(operatorIds))) {
    throw new KeysharesValidationError(
      KeysharesValidationErrors.ClusterMismatch
    );
  }
};
const validateKeysharesJSON = async ({
  account,
  operators,
  keyshares
}) => {
  const ownedOperators = ownedInput(operators);
  const shares = (await KeyShares.fromJson(keyshares)).list();
  await checkKeysharesItems({ account, operators: ownedOperators, shares });
  return shares;
};
const generateKeyShares = async (config, args) => {
  const network = resolveShareNetworkByInstance(
    config?.chain?.id,
    config?.contractAddresses?.setter
  );
  if (typeof args !== "object" || args === null) {
    throw new ShareCreationError("arguments", "expected one argument object");
  }
  const keystores = Array.isArray(args.keystore) ? [...args.keystore] : [args.keystore];
  const { operatorKeys, operatorIds, ownerAddress, nonce } = args;
  if (!Array.isArray(operatorKeys) || !Array.isArray(operatorIds) || operatorKeys.length !== operatorIds.length) {
    throw new ShareCreationError(
      "operators",
      "operatorKeys and operatorIds must be arrays of the same length"
    );
  }
  if (typeof nonce !== "number" || !Number.isSafeInteger(nonce) || nonce < 0 || !Number.isSafeInteger(nonce + keystores.length - 1)) {
    throw new ShareCreationError(
      "nonce",
      "owner nonce must be a nonnegative safe integer for every keystore"
    );
  }
  const operators = operatorKeys.map((operatorKey, index) => ({
    id: operatorIds[index],
    operatorKey
  }));
  const ssvKeys2 = new SSVKeys();
  const payloads = [];
  for (let i = 0; i < keystores.length; i++) {
    let validatorSecretKey;
    try {
      ({ privateKey: validatorSecretKey } = await ssvKeys2.extractKeys(
        keystores[i],
        args.keystorePassword
      ));
    } catch (error) {
      const reason = error instanceof EthereumWalletError || error instanceof KeyStorePasswordError ? error.message : "not a valid keystore";
      throw new ShareCreationError(
        "keystore",
        `keystore ${i} could not be decrypted: ${reason}`
      );
    }
    const item = await createSharesFor(network, {
      validatorSecretKey,
      operators,
      ownerAddress,
      nonce: nonce + i,
      network: network.name
    });
    const payload = item.payload;
    payload.registration = {
      ownerAddress: item.data.ownerAddress,
      ownerNonce: nonce + i,
      chainId: network.chainId,
      contractAddress: network.contractAddress
    };
    payloads.push(payload);
  }
  return payloads;
};
const getOperatorCapacity = async (config, operatorId) => {
  const [operator, limit] = await Promise.all([
    config.api.getOperator({
      id: operatorId
    }),
    config.contract.ssv.read.getValidatorsPerOperatorLimit()
  ]);
  if (!operator?.operator) return 0;
  return limit - Number(operator.operator.validatorCount);
};
const isKeySharesFileShare = (share) => {
  return !!share && typeof share === "object" && "data" in share && "payload" in share;
};
const isPayloadOnlyShare = (share) => {
  return !!share && typeof share === "object" && "sharesData" in share && "publicKey" in share && "operatorIds" in share && !("data" in share) && !("payload" in share);
};
const toWebappOperatorKey = (operatorKey) => {
  if (operatorKey.startsWith("LS0tLS1CRUdJTi")) {
    return operatorKey;
  }
  return Buffer.from(operatorKey, "utf-8").toString("base64");
};
const buildOperatorMap = async (config, payloadOperatorIds, providedOperators) => {
  if (providedOperators) {
    return new Map(
      providedOperators.map((operator) => [
        operator.id,
        {
          ...operator,
          operatorKey: toWebappOperatorKey(operator.operatorKey)
        }
      ])
    );
  }
  if (!payloadOperatorIds.length) {
    return /* @__PURE__ */ new Map();
  }
  const uniqueOperatorIds = [...new Set(payloadOperatorIds.flat())];
  const { operators } = await config.api.getOperators({
    operatorIds: uniqueOperatorIds.map(String)
  });
  if (operators.length !== uniqueOperatorIds.length) {
    throw new Error(
      "writeKeysharesFile could not fetch all operators required to build the webapp keyshares format."
    );
  }
  return new Map(
    operators.map((operator) => [
      Number(operator.id),
      {
        id: Number(operator.id),
        operatorKey: toWebappOperatorKey(operator.publicKey)
      }
    ])
  );
};
const legacyRefusal = (index) => new KeySharesFileError(
  `writeKeysharesFile: keyshares item ${index} is in the legacy layout; ${LEGACY_WRITE_REFUSAL}`
);
const checkWriterContext = (snapshot, index, args) => {
  const problem = writerContextProblem(
    snapshot.metadata,
    index,
    args.ownerAddress,
    args.nonce
  );
  if (problem) throw new KeySharesFileError(`writeKeysharesFile: ${problem}`);
};
const prepareShare = (config, share, index, args) => {
  if (isKeySharesItem(share) || isKeySharesFileShare(share)) {
    const layout2 = payloadLayout(share.payload);
    if (layout2 === "legacy") throw legacyRefusal(index);
    const { snapshot: snapshot2, fileItem } = preparePoPItem(share);
    checkWriterContext(snapshot2, index, args);
    return { snapshot: snapshot2, fileItem };
  }
  if (!isPayloadOnlyShare(share)) {
    throw new Error(
      "writeKeysharesFile received an unsupported keyshares shape."
    );
  }
  const layout = payloadLayout(share);
  if (layout === "legacy") throw legacyRefusal(index);
  if (layout !== "pop") {
    throw new KeySharesFileError(
      `writeKeysharesFile: keyshares item ${index} shares data fit neither layout for its operator count`
    );
  }
  const recorded = snapshotPayload(share);
  if (recorded) {
    checkWriterContext(recorded, index, args);
    return { snapshot: recorded };
  }
  if (!args.ownerAddress || typeof args.nonce !== "number") {
    throw new Error(
      "writeKeysharesFile requires ownerAddress and nonce when shares contain payload-only keyshares."
    );
  }
  const network = resolveShareNetworkByInstance(
    config?.chain?.id,
    config?.contractAddresses?.setter
  );
  const snapshot = snapshotPayload({
    sharesData: share.sharesData,
    publicKey: share.publicKey,
    operatorIds: share.operatorIds,
    registration: {
      ownerAddress: args.ownerAddress,
      ownerNonce: args.nonce + index,
      chainId: network.chainId,
      contractAddress: network.contractAddress
    }
  });
  return { snapshot };
};
const payloadFileItem = (snapshot, operatorMap) => {
  const operators = snapshot.context.operatorIds.map((operatorId) => {
    const operator = operatorMap.get(Number(operatorId));
    if (!operator) {
      throw new Error(
        `writeKeysharesFile could not resolve operator ${operatorId} for the webapp keyshares format.`
      );
    }
    return { id: Number(operatorId), operatorKey: operator.operatorKey };
  });
  return fileItemOf(snapshot, operators);
};
const getParentDirectory = (filePath) => {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const lastSeparatorIndex = normalizedPath.lastIndexOf("/");
  if (lastSeparatorIndex === -1) {
    return ".";
  }
  if (lastSeparatorIndex === 0) {
    return normalizedPath[0];
  }
  return normalizedPath.slice(0, lastSeparatorIndex);
};
const writeKeysharesFile = async (config, args) => {
  const { path, shares } = args;
  if (!shares.length) {
    throw new Error(
      "writeKeysharesFile requires at least one keyshares item to write a file."
    );
  }
  const prepared = shares.map(
    (share, index) => prepareShare(config, share, index, args)
  );
  const providedOperators = args.operators === void 0 ? void 0 : ownedInput(args.operators);
  const payloadOperatorIds = prepared.filter(({ fileItem }) => fileItem === void 0).map(({ snapshot }) => snapshot.context.operatorIds.map(Number));
  for (const { snapshot } of prepared) {
    await verifySharePoP(snapshot.sharesData, snapshot.context);
  }
  const operatorMap = await buildOperatorMap(
    config,
    payloadOperatorIds,
    providedOperators
  );
  const normalizedShares = prepared.map(
    ({ snapshot, fileItem }) => fileItem ?? payloadFileItem(snapshot, operatorMap)
  );
  const keySharesFile = {
    version: POP_FILE_VERSION,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    shares: normalizedShares
  };
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir(getParentDirectory(path), { recursive: true });
  await writeFile(path, JSON.stringify(keySharesFile, null, 2), {
    encoding: "utf-8"
  });
};
const computeDailyAmount = (value, days) => {
  const scale = 10 ** 6;
  const scaledDays = BigInt(days * scale);
  return value * scaledDays * BigInt(globals.BLOCKS_PER_DAY) / BigInt(scale);
};
const calcDepositFromRunway = async (config, { clusterId, runway }) => {
  const { cluster } = await config.api.getCluster({ id: clusterId });
  if (!cluster) {
    throw new Error("Cluster not found");
  }
  const { operators } = await config.api.getOperators({
    operatorIds: cluster.operatorIds
  });
  if (!operators) {
    throw new Error("Operators not found");
  }
  const { daovalues: daoValues } = await config.api.getDaoValues({
    daoAddress: config.contractAddresses.setter
  });
  if (!daoValues) {
    throw new Error("DAO values not found");
  }
  const isSsvCluster = cluster.feeAsset === ClusterFeeAssetTypes.SSV;
  const operatorsFee = operators.reduce(
    (acc, operator) => acc + BigInt(isSsvCluster ? operator.feeSSV : operator.fee),
    0n
  );
  const networkFee = BigInt(
    isSsvCluster ? daoValues.networkFeeSSV : daoValues.networkFee
  );
  const minimumLiquidationCollateral = BigInt(
    isSsvCluster ? daoValues.minimumLiquidationCollateralSSV : daoValues.minimumLiquidationCollateral
  );
  const liquidationThreshold = BigInt(
    isSsvCluster ? daoValues.liquidationThresholdSSV : daoValues.liquidationThreshold
  );
  const effectiveBalanceValidatorUnits = BigInt(cluster.effectiveBalance) * BigInt(globals.VUNITS_PRECISION) / 32n;
  const validatorUnits = effectiveBalanceValidatorUnits / BigInt(globals.VUNITS_PRECISION) || 1n;
  const burnRate = (operatorsFee + networkFee) * validatorUnits || 1n;
  const liquidationCollateral = bigintMax(
    minimumLiquidationCollateral,
    burnRate * liquidationThreshold
  );
  const residualBalance = computeDailyAmount(burnRate, runway);
  return residualBalance + liquidationCollateral;
};
const createUtils = (config) => ({
  generateKeyShares: generateKeyShares.bind(null, config),
  writeKeysharesFile: writeKeysharesFile.bind(null, config),
  validateKeysharesJSON,
  validateSharesPreRegistration: validateSharesPreRegistration.bind(
    null,
    config
  ),
  getOperatorCapacity: getOperatorCapacity.bind(
    null,
    config
  ),
  getClusterBalance: getClusterBalance.bind(null, config),
  calcDepositFromRunway: calcDepositFromRunway.bind(
    null,
    config
  )
});
class SSVSDK {
  config;
  clusters;
  dao;
  operators;
  api;
  contract;
  utils;
  constructor(props) {
    if (isConfig(props)) {
      this.config = props;
    } else {
      if (hasIncompletePrebuiltConfigShape(props)) {
        throw new Error(
          "Incomplete prebuilt config object: this looks like a normalized SDK config but is missing or has an invalid value for one of its required fields (publicClient, chain, api, contractAddresses, contract, subgraph, rest, beacon). Provide a complete config object, or pass ConfigArgs (publicClient/walletClient/extendedConfig) instead."
        );
      }
      this.config = createConfig(props);
    }
    this.clusters = createClusterManager(this.config);
    this.dao = createDaoManager(this.config);
    this.operators = createOperatorManager(this.config);
    this.api = this.config.api;
    this.contract = this.config.contract;
    this.utils = createUtils(this.config);
  }
  connectWallet(walletClient) {
    configArgsSchema.parse({
      publicClient: this.config.publicClient,
      walletClient
    });
    this.config.walletClient = walletClient;
    this.config.contract = createContractInteractions({
      walletClient,
      publicClient: this.config.publicClient,
      addresses: this.config.contractAddresses
    });
    this.contract = this.config.contract;
    this.operators = createOperatorManager(this.config);
    return this;
  }
}
const CONFIG_RETURN_TYPE_ONLY_KEYS = [
  "chain",
  "api",
  "contractAddresses",
  "contract",
  "subgraph",
  "rest",
  "beacon"
];
const hasIncompletePrebuiltConfigShape = (props) => {
  if (!isNonNullObject(props)) {
    return false;
  }
  const looksPrebuilt = CONFIG_RETURN_TYPE_ONLY_KEYS.some(
    (key) => key in props
  );
  return looksPrebuilt && !isConfig(props);
};
export {
  P as BeaconHttpError,
  Q as BeaconValidationError,
  KeyShares,
  KeySharesItem,
  O as OperatorPublicKeyError,
  b as OperatorsCountsMismatchError,
  SSVKeys,
  c as SSVKeysException,
  SSVSDK,
  R as chainIds,
  S as chains,
  contracts,
  createBeaconAPI,
  createClusterManager,
  createConfig,
  createContractInteractions,
  createDaoManager,
  createOperatorManager,
  createQueries,
  createReader,
  createSSVAPI,
  d as createShares,
  createUtils,
  createWriter,
  getBeaconAPI,
  T as getBeaconValidator,
  U as getBeaconValidatorLifecycleStage,
  V as getBeaconValidatorState,
  W as getBeaconValidatorStates,
  X as getBeaconValidators,
  getCluster,
  getClusterBalance$1 as getClusterBalance,
  getClusterSnapshot,
  getClusters,
  getDaoValues,
  getOperator,
  getOperators,
  getOwnerNonce,
  getQueries,
  getValidator,
  getValidators,
  globals,
  graph_endpoints,
  Y as hoodi,
  isConfig,
  isNonNullObject,
  Z as networks,
  paid_graph_endpoints,
  registerValidatorsByClusterSizeLimits,
  rest_endpoints,
  $ as waitForBeaconValidatorActivation
};
