/**
 * Checks: event readers verify share proofs of possession (PoP) from
 * bound event evidence, and the offline validators take a named network
 * context, with legacy behavior preserved.
 *
 * Oracles, all outside the SDK code under test:
 * - the node event handler
 *   (`eth/eventhandler/event_handler.go` processBlockEvents walks a block's
 *   logs in order; `eth/eventhandler/handlers.go` handleValidatorAdded reads
 *   the owner's next nonce and bumps it before any validation, so a rejected
 *   event still uses its nonce; `verifySignature` signs the 16-bit nonce;
 *   `sharepop.VerifyProofs` binds chain ID and the registry contract). The
 *   `nodeNonces` model below restates that order independently;
 * - the PoP wire layout and message encoding, restated field by field in
 *   `referencePreimage` and `buildPoP` (bls-eth-wasm signs, viem hashes);
 * - the ValidatorAdded signature text and viem's ABI parameter encoder for the
 *   synthetic logs (the SDK decodes them with its own ABI);
 * - the node network table for the Hoodi and Hoodi stage setters.
 *
 * Transports: every public client runs over a local JSON-RPC responder that
 * answers only receipts and logs of one synthetic block; the subgraph
 * endpoint is a local URL served by a stubbed `fetch`. Any other request
 * fails the test. No request leaves the process and nothing is written.
 *
 * Seeded sweep: unsigned seed 0x53535650 picks operator IDs, prior nonces,
 * target positions and signing faults for every committee size x layout x
 * context x nonce band cell; every cell runs through both instance readers
 * and the offline validator, and coverage is asserted.
 */
import {
  bytesToHex,
  createPublicClient,
  createWalletClient,
  custom,
  encodeAbiParameters,
  getAddress,
  hexToBytes,
  keccak256,
  pad,
  parseAbiParameters,
  toBytes,
  toHex,
  type Address,
  type Chain,
  type Hex,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { mainnet } from 'viem/chains';
import type { SecretKeyType } from 'bls-eth-wasm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { contracts, hoodi } from '@/config';
import bls, { ensureBls } from '@/libs/ssv-keys/BLS';
import { SSVKeysException } from '@/libs/ssv-keys/exceptions/base';
import { OwnerNonceFormatError } from '@/libs/ssv-keys/exceptions/keystore';
import legacyItem from '@/libs/ssv-keys/KeyShares/__test__/mock-key-shares/item-with-operators.json';
import { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import { SSVKeys } from '@/libs/ssv-keys/SSVKeys';
import { validateEvent } from '@/libs/utils/methods/keyshares';
import { SSVSDK } from '@/sdk';

// ---------------------------------------------------------------------------
// Independent constants and byte helpers
// ---------------------------------------------------------------------------

const SEED = 0x53535650;
const popLength = (n: number) => 96 + 400 * n;
const legacyLength = (n: number) => 96 + 304 * n;

/** Node network configuration. */
const HOODI_SETTER = getAddress('0x58410Bef803ECd7E63B23664C586A6DB72DAf59c');
const STAGE_SETTER = getAddress('0xc07B3E9671f884FDa67E1e7D43d952E0e1369fd8');
const HOODI_CHAIN = 560048n;
type DomainName = 'hoodi' | 'hoodi-stage';
const DOMAINS: Record<DomainName, { chainId: bigint; contract: Address }> = {
  hoodi: { chainId: HOODI_CHAIN, contract: HOODI_SETTER },
  'hoodi-stage': { chainId: HOODI_CHAIN, contract: STAGE_SETTER },
};

const OWNER_A = getAddress(`0x${'a1'.repeat(20)}`);
const OWNER_B = getAddress(`0x${'b2'.repeat(20)}`);
const OWNER_C = getAddress(`0x${'c3'.repeat(20)}`);
const TOKEN = getAddress(`0x${'70'.repeat(20)}`);
const SUBGRAPH = 'http://subgraph.local/hoodi';

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};
const u64be = (value: bigint): Uint8Array => {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, value, false);
  return out;
};
const u16be = (value: number): Uint8Array => {
  const out = new Uint8Array(2);
  new DataView(out.buffer).setUint16(0, value, false);
  return out;
};
const keccak = (data: Uint8Array): Uint8Array => keccak256(data, 'bytes');
const patterned = (length: number, salt: number): Uint8Array =>
  Uint8Array.from({ length }, (_, j) => (salt * 29 + j * 13 + 7) & 0xff);
const label32 = (label: string): Hex => keccak256(toBytes(label));

/** The PoP message preimage, field by field, big-endian. */
const referencePreimage = (
  domain: { chainId: bigint; contract: Address },
  owner: Address,
  nonce16: number,
  validatorPublicKey: Uint8Array,
  sharePublicKey: Uint8Array,
  operatorId: bigint,
  encryptedKey: Uint8Array,
): Uint8Array =>
  concat(
    new TextEncoder().encode('SSV_SHARE_POP_V1'),
    u64be(domain.chainId),
    hexToBytes(domain.contract),
    hexToBytes(owner),
    u16be(nonce16),
    validatorPublicKey,
    sharePublicKey,
    u64be(operatorId),
    keccak(encryptedKey),
  );

/** σ message: `${EIP-55 owner}:${nonce mod 65,536}` (node verifySignature). */
const sigmaMessage = (owner: Address, nonce16: number): Uint8Array =>
  keccak(toBytes(`${getAddress(owner)}:${nonce16}`));

const secretFrom = (label: string): SecretKeyType => {
  const sk = new bls.SecretKey();
  sk.setLittleEndianMod(keccak(toBytes(label)));
  return sk;
};
const blsId = (value: bigint) => {
  const id = new bls.Id();
  id.setStr(value.toString(10));
  return id;
};
const quorumOf = (n: number) => n - (n - 1) / 3;

interface Signed {
  sharesData: Hex;
  publicKey: Hex;
  operatorIds: bigint[];
}

type Fault = 'none' | 'sigma' | 'last-proof' | 'proof-2';

/**
 * A PoP payload signed by an independently built polynomial split for the
 * given domain, owner and logical nonce. `fault` corrupts σ or a proof.
 */
const buildPoP = (o: {
  label: string;
  ids: readonly bigint[];
  owner: Address;
  nonce: number;
  domain: DomainName;
  fault?: Fault;
}): Signed => {
  const n = o.ids.length;
  const coefficients = Array.from({ length: quorumOf(n) }, (_, c) =>
    secretFrom(`${o.label}/coefficient/${c}`),
  );
  const validatorPublicKey = coefficients[0].getPublicKey().serialize();
  const shareSecrets = o.ids.map((id) => {
    const share = new bls.SecretKey();
    share.share(coefficients, blsId(id));
    return share;
  });
  const nonce16 = o.nonce % 65536;
  const sharePublicKeys = shareSecrets.map((s) => s.getPublicKey().serialize());
  const encryptedKeys = o.ids.map((_, i) => patterned(256, o.nonce + i));
  const sigma = coefficients[0]
    .sign(sigmaMessage(o.owner, o.fault === 'sigma' ? nonce16 ^ 1 : nonce16))
    .serialize();
  const proofs = shareSecrets.map((s, i) => {
    const bad =
      (o.fault === 'last-proof' && i === n - 1) ||
      (o.fault === 'proof-2' && i === 2);
    const signer = bad ? shareSecrets[(i + 1) % n] : s;
    return signer
      .sign(
        keccak(
          referencePreimage(
            DOMAINS[o.domain],
            o.owner,
            nonce16,
            validatorPublicKey,
            sharePublicKeys[i],
            o.ids[i],
            encryptedKeys[i],
          ),
        ),
      )
      .serialize();
  });
  const bytes = concat(sigma, ...sharePublicKeys, ...encryptedKeys, ...proofs);
  expect(bytes.length).toBe(popLength(n));
  return {
    sharesData: bytesToHex(bytes),
    publicKey: bytesToHex(validatorPublicKey),
    operatorIds: [...o.ids],
  };
};

/** A legacy-layout payload whose σ is signed for the owner and nonce. */
const buildLegacy = (o: {
  label: string;
  ids: readonly bigint[];
  owner: Address;
  nonce: number;
  fault?: Fault;
}): Signed => {
  const n = o.ids.length;
  const secret = secretFrom(`${o.label}/validator`);
  const nonce16 = o.nonce % 65536;
  const sigma = secret
    .sign(sigmaMessage(o.owner, o.fault === 'sigma' ? nonce16 ^ 1 : nonce16))
    .serialize();
  const keys = o.ids.map((_, i) =>
    secretFrom(`${o.label}/share/${i}`).getPublicKey().serialize(),
  );
  const encrypted = o.ids.map((_, i) => patterned(256, 1000 + i));
  const bytes = concat(sigma, ...keys, ...encrypted);
  expect(bytes.length).toBe(legacyLength(n));
  return {
    sharesData: bytesToHex(bytes),
    publicKey: bytesToHex(secret.getPublicKey().serialize()),
    operatorIds: [...o.ids],
  };
};

/** Replace the last proof with one copied from another payload. */
const withForeignLastProof = (target: Hex, donor: Hex): Hex => {
  const bytes = hexToBytes(target);
  const from = hexToBytes(donor);
  bytes.set(from.subarray(from.length - 96), bytes.length - 96);
  return bytesToHex(bytes);
};

/** Independent Base64 of the 256-byte ciphertext slots of a payload. */
const ciphertextSlots = (shares: Hex, n: number): string[] => {
  const bytes = hexToBytes(shares);
  return Array.from({ length: n }, (_, i) =>
    Buffer.from(
      bytes.subarray(96 + 48 * n + 256 * i, 96 + 48 * n + 256 * (i + 1)),
    ).toString('base64'),
  );
};
const sharePublicKeySlots = (shares: Hex, n: number): string[] => {
  const bytes = hexToBytes(shares);
  return Array.from({ length: n }, (_, i) =>
    bytesToHex(bytes.subarray(96 + 48 * i, 96 + 48 * (i + 1))),
  );
};

// ---------------------------------------------------------------------------
// Synthetic chain: one block, its receipts and the canonical log response
// ---------------------------------------------------------------------------

const VALIDATOR_ADDED_SIGNATURE =
  'ValidatorAdded(address,uint64[],bytes,bytes,(uint32,uint64,uint64,bool,uint256))';
const VALIDATOR_ADDED_TOPIC = keccak256(toBytes(VALIDATOR_ADDED_SIGNATURE));
const TRANSFER_TOPIC = keccak256(toBytes('Transfer(address,address,uint256)'));
const DATA_TYPES = parseAbiParameters(
  'uint64[], bytes, bytes, (uint32, uint64, uint64, bool, uint256)',
);

interface ChainLog {
  address: Address;
  topics: Hex[];
  data: Hex;
  logIndex: number;
  tx: Hex;
  /** For ValidatorAdded logs: the owner topic and the payload. */
  owner?: Address;
  payload?: Signed;
}

const validatorAddedLog = (
  address: Address,
  owner: Address,
  payload: Signed,
): Omit<ChainLog, 'logIndex' | 'tx'> => ({
  address,
  topics: [VALIDATOR_ADDED_TOPIC, pad(owner.toLowerCase() as Hex)],
  data: encodeAbiParameters(DATA_TYPES, [
    payload.operatorIds,
    payload.publicKey,
    payload.sharesData,
    [1, 0n, 0n, true, 0n],
  ]),
  owner,
  payload,
});

const txHash = (name: string): Hex => label32(`tx/${name}`);

type RpcLog = {
  address: Address;
  topics: Hex[];
  data: Hex;
  blockHash: Hex | null;
  blockNumber: Hex | null;
  transactionHash: Hex | null;
  transactionIndex: Hex | null;
  logIndex: Hex | null;
  removed: boolean;
};

interface World {
  number: bigint;
  hash: Hex;
  logs: ChainLog[];
  /** Applied to every eth_getLogs answer (canonical: identity). */
  logsFault: (logs: RpcLog[]) => RpcLog[];
  /** Applied to every receipt. */
  receiptFault: (receipt: Record<string, unknown>) => Record<string, unknown>;
  /** Owner nonce at the previous block; null = no account record. */
  priorNonce: Record<string, number | null>;
  /** Owner nonce at the indexed head. */
  headNonce: Record<string, number | null>;
  head: number;
  failHistorical: boolean;
  failHead: boolean;
  rpc: string[];
  unexpected: string[];
  graph: { owner: string; block?: number }[];
}

const newWorld = (
  number: bigint,
  logs: Array<Omit<ChainLog, 'logIndex'> & { logIndex?: number }>,
): World => ({
  number,
  hash: label32(`block/${number}`),
  logs: logs.map((l, i) => ({ ...l, logIndex: l.logIndex ?? i })),
  logsFault: (l) => l,
  receiptFault: (r) => r,
  priorNonce: {},
  headNonce: {},
  head: Number(number) + 5,
  failHistorical: false,
  failHead: false,
  rpc: [],
  unexpected: [],
  graph: [],
});

const txIndexOf = (world: World, tx: Hex) =>
  [...new Set(world.logs.map((l) => l.tx))].indexOf(tx);

const rpcLog = (world: World, log: ChainLog): RpcLog => ({
  address: log.address,
  topics: [...log.topics],
  data: log.data,
  blockHash: world.hash,
  blockNumber: toHex(world.number),
  transactionHash: log.tx,
  transactionIndex: toHex(txIndexOf(world, log.tx)),
  logIndex: toHex(log.logIndex),
  removed: false,
});

const receiptOf = (world: World, hash: Hex) => {
  const logs = world.logs.filter((l) => l.tx === hash);
  if (!logs.length) return null;
  return world.receiptFault({
    transactionHash: hash,
    transactionIndex: toHex(txIndexOf(world, hash)),
    blockHash: world.hash,
    blockNumber: toHex(world.number),
    from: OWNER_A,
    to: HOODI_SETTER,
    cumulativeGasUsed: '0x1',
    gasUsed: '0x1',
    effectiveGasPrice: '0x1',
    contractAddress: null,
    logs: logs.map((l) => rpcLog(world, l)),
    logsBloom: `0x${'00'.repeat(256)}`,
    status: '0x1',
    type: '0x2',
  });
};

/** What a correct node answers to eth_getLogs for the block. */
const nodeLogs = (world: World, filter: Record<string, unknown>): RpcLog[] => {
  const from = filter.fromBlock as Hex | undefined;
  const to = filter.toBlock as Hex | undefined;
  if (filter.blockHash !== undefined && filter.blockHash !== world.hash) {
    return [];
  }
  if (
    from !== undefined &&
    (BigInt(from) > world.number || BigInt(to ?? from) < world.number)
  ) {
    return [];
  }
  const address = filter.address as string | string[] | undefined;
  const addresses = (
    address === undefined ? [] : Array.isArray(address) ? address : [address]
  ).map((a) => a.toLowerCase());
  const topics = (filter.topics ?? []) as (Hex | Hex[] | null)[];
  return world.logs
    .filter(
      (l) => !addresses.length || addresses.includes(l.address.toLowerCase()),
    )
    .filter((l) =>
      topics.every((t, i) => {
        if (t === null || t === undefined) return true;
        const wanted = (Array.isArray(t) ? t : [t]).map((x) => x.toLowerCase());
        return (
          l.topics[i] !== undefined &&
          wanted.includes(l.topics[i].toLowerCase())
        );
      }),
    )
    .map((l) => rpcLog(world, l));
};

let current: World | undefined;

const READ_METHODS = new Set([
  'eth_getTransactionReceipt',
  'eth_getLogs',
  'eth_chainId',
]);

const transportFor = (chain: Chain) =>
  custom({
    request: async ({
      method,
      params,
    }: {
      method: string;
      params?: unknown;
    }) => {
      const world = current!;
      world.rpc.push(method);
      if (method === 'eth_chainId') return toHex(chain.id);
      if (method === 'eth_getTransactionReceipt') {
        return receiptOf(world, (params as Hex[])[0]);
      }
      if (method === 'eth_getLogs') {
        const filter = (params as Record<string, unknown>[])[0];
        return world.logsFault(nodeLogs(world, filter));
      }
      world.unexpected.push(method);
      throw new Error(`local transport: unexpected ${method}`);
    },
  });

/** Subgraph over a stubbed fetch, shaped as The Graph answers. */
const subgraphFetch = async (
  input: unknown,
  init?: { body?: unknown },
): Promise<Response> => {
  const world = current!;
  const url = String(input instanceof URL ? input.href : input);
  if (!url.startsWith(SUBGRAPH)) {
    world.unexpected.push(`fetch ${url}`);
    throw new Error(`stubbed fetch: unexpected ${url}`);
  }
  const body = JSON.parse(String(init?.body)) as {
    query: string;
    variables: { owner: string; block?: number };
  };
  const json = (value: unknown) =>
    new Response(JSON.stringify(value), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  const { owner, block } = body.variables;
  if (!/account\(/.test(body.query)) {
    world.unexpected.push(`subgraph ${body.query.slice(0, 40)}`);
    return json({ errors: [{ message: 'unexpected query' }] });
  }
  world.graph.push(
    block === undefined ? { owner } : { owner, block: Number(block) },
  );
  const key = owner.toLowerCase();
  const account = (nonce: number | null | undefined) =>
    nonce === null || nonce === undefined ? null : { nonce: String(nonce) };
  if (block !== undefined) {
    if (world.failHistorical) {
      return json({
        errors: [
          {
            message: `Failed to decode \`block.number\` value: subgraph has only indexed up to block number ${world.head}`,
          },
        ],
      });
    }
    return json({ data: { account: account(world.priorNonce[key]) } });
  }
  if (world.failHead) {
    return json({ errors: [{ message: 'indexing error' }] });
  }
  return json({
    data: {
      _meta: { block: { number: world.head } },
      account: account(world.headNonce[key]),
    },
  });
};

const makeSdk = (o: {
  chain?: Chain;
  setter?: Address;
  wallet?: Address;
}): SSVSDK => {
  const chain = o.chain ?? hoodi;
  const transport = transportFor(chain);
  const publicClient = createPublicClient({
    chain,
    transport,
  }) as unknown as PublicClient;
  const walletClient = o.wallet
    ? (createWalletClient({
        account: o.wallet,
        chain,
        transport,
      }) as unknown as WalletClient)
    : undefined;
  return new SSVSDK({
    publicClient,
    walletClient,
    extendedConfig: {
      subgraph: { endpoint: SUBGRAPH },
      ...(o.setter ? { contracts: { setter: o.setter } } : {}),
    },
  });
};

// ---------------------------------------------------------------------------
// Node model: nonce per ValidatorAdded log, in block order
// ---------------------------------------------------------------------------

/**
 * Node handleValidatorAdded: for each log of the registry contract in
 * block order, nonce = next nonce of the event owner, then bump it, whether
 * the event is accepted or rejected. Logs of other contracts are not seen.
 */
const nodeNonces = (world: World, registry: Address) => {
  const next = new Map<string, number>();
  const out = new Map<number, { owner: Address; nonce: number }>();
  for (const log of [...world.logs].sort((a, b) => a.logIndex - b.logIndex)) {
    if (
      log.address.toLowerCase() !== registry.toLowerCase() ||
      log.topics[0] !== VALIDATOR_ADDED_TOPIC ||
      !log.owner
    ) {
      continue;
    }
    const key = log.owner.toLowerCase();
    const nonce = next.get(key) ?? world.priorNonce[key] ?? 0;
    out.set(log.logIndex, { owner: log.owner, nonce });
    next.set(key, nonce + 1);
  }
  return out;
};

// ---------------------------------------------------------------------------
// Result views (the readers' additive PoP fields)
// ---------------------------------------------------------------------------

type ReceiptVerdict = {
  status?: 'verified' | 'invalid' | 'unverifiable';
  reason?: string;
  failedStep?: string;
  operatorId?: bigint;
  ownerNonce?: number;
  sharesPublicKeys?: string[];
  encryptedKeys?: string[];
};
type BlockValidation = {
  isValid: boolean;
  isSharesValid: boolean;
  sharesPublicKeys?: string[];
  encryptedKeys?: string[];
  memo: { message: string; data: string; blockNumber: number }[];
  failedStep?: string;
  operatorId?: bigint;
};
type BlockReport = {
  isValid: boolean;
  status?: 'verified' | 'invalid' | 'unverifiable';
  reason?: string;
  validations: {
    event: { logIndex: number | null; args: { owner?: Address } };
    validation: BlockValidation;
  }[];
  invalids: unknown[];
  ownerNonceAtBlock?: number;
  block: number;
};

const readReceipt = async (sdk: SSVSDK, hash: Hex) =>
  (await validateEvent(sdk.config, hash)) as unknown as ReceiptVerdict | false;
const readBlock = async (
  sdk: SSVSDK,
  hash: Hex,
  ownerAddress?: Address,
): Promise<BlockReport> =>
  (await sdk.clusters.validateSharesPostRegistration(
    ownerAddress ? { txHash: hash, ownerAddress } : { txHash: hash },
  )) as unknown as BlockReport;

const expectReadOnly = (world: World) => {
  expect(world.unexpected).toEqual([]);
  expect(world.rpc.every((m) => READ_METHODS.has(m))).toBe(true);
};

const expectUnverifiableReceipt = (
  verdict: ReceiptVerdict | false,
  reason: RegExp,
) => {
  expect(verdict).not.toBe(false);
  const v = verdict as ReceiptVerdict;
  expect(v.status).toBe('unverifiable');
  expect(v.reason).toMatch(reason);
  expect(v).not.toHaveProperty('ownerNonce');
  expect(v).not.toHaveProperty('sharesPublicKeys');
};
const expectUnverifiableBlock = (report: BlockReport, reason: RegExp) => {
  expect(report.status).toBe('unverifiable');
  expect(report.reason).toMatch(reason);
  expect(report.isValid).toBe(false);
  expect(report.validations).toEqual([]);
  expect(report.invalids).toEqual([]);
  expect(report.ownerNonceAtBlock).toBeUndefined();
  expect(report.block).toBe(Number(current!.number));
};

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const IDS4 = [1n, 2n, 3n, 4n];
const IDS7 = [11n, 12n, 13n, 14n, 15n, 16n, 17n];
/** Above 2^32 and above 2^53: survives only lossless conversion. */
const BIG_IDS = [3n, 77n, 4294967311n, 2n ** 60n + 7n];
const BLOCK = 1000n;
const PRIOR = Number(BLOCK) - 1;

interface Scenario {
  world: () => World;
  tx: Record<string, Hex>;
  payload: Record<string, Signed>;
}

let S: Scenario;

/**
 * Block 1000 (Hoodi registry), logs in block order:
 *   0 T1 A PoP nonce 7
 *   1 T1 A PoP nonce 8, proof of operator 3 by another share (rejected)
 *   2 T2 B PoP nonce 3
 *   3 T2 token Transfer (unrelated)
 *   4 T3 A PoP on the stage registry (another contract)
 *   5 T4 A PoP nonce 9, operator IDs above 2^32 and 2^53
 *   6 T4 A legacy nonce 10
 *   7 T5 A legacy nonce 11
 *   8 T5 A PoP nonce 12, seven operators
 *   9 T6 C PoP nonce 0 (no account record before the block)
 *  10 T7 A PoP nonce 13, σ over another nonce (rejected)
 */
const buildScenario = (): Scenario => {
  const tx = {
    T1: txHash('T1'),
    T2: txHash('T2'),
    T3: txHash('T3'),
    T4: txHash('T4'),
    T5: txHash('T5'),
    T6: txHash('T6'),
    T7: txHash('T7'),
  };
  const payload = {
    a7: buildPoP({
      label: 'a7',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 7,
      domain: 'hoodi',
    }),
    a8bad: buildPoP({
      label: 'a8',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 8,
      domain: 'hoodi',
      fault: 'proof-2',
    }),
    b3: buildPoP({
      label: 'b3',
      ids: IDS4,
      owner: OWNER_B,
      nonce: 3,
      domain: 'hoodi',
    }),
    aStage: buildPoP({
      label: 'aStage',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 0,
      domain: 'hoodi-stage',
    }),
    a9big: buildPoP({
      label: 'a9',
      ids: BIG_IDS,
      owner: OWNER_A,
      nonce: 9,
      domain: 'hoodi',
    }),
    a10legacy: buildLegacy({
      label: 'a10',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 10,
    }),
    a11legacy: buildLegacy({
      label: 'a11',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 11,
    }),
    a12: buildPoP({
      label: 'a12',
      ids: IDS7,
      owner: OWNER_A,
      nonce: 12,
      domain: 'hoodi',
    }),
    c0: buildPoP({
      label: 'c0',
      ids: IDS4,
      owner: OWNER_C,
      nonce: 0,
      domain: 'hoodi',
    }),
    a13badSigma: buildPoP({
      label: 'a13',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 13,
      domain: 'hoodi',
      fault: 'sigma',
    }),
  };
  const transfer = {
    address: TOKEN,
    topics: [
      TRANSFER_TOPIC,
      pad(OWNER_B.toLowerCase() as Hex),
      pad(OWNER_A.toLowerCase() as Hex),
    ],
    data: pad('0x01'),
  };
  const world = () => {
    const w = newWorld(BLOCK, [
      { ...validatorAddedLog(HOODI_SETTER, OWNER_A, payload.a7), tx: tx.T1 },
      { ...validatorAddedLog(HOODI_SETTER, OWNER_A, payload.a8bad), tx: tx.T1 },
      { ...validatorAddedLog(HOODI_SETTER, OWNER_B, payload.b3), tx: tx.T2 },
      { ...transfer, tx: tx.T2 },
      {
        ...validatorAddedLog(STAGE_SETTER, OWNER_A, payload.aStage),
        tx: tx.T3,
      },
      { ...validatorAddedLog(HOODI_SETTER, OWNER_A, payload.a9big), tx: tx.T4 },
      {
        ...validatorAddedLog(HOODI_SETTER, OWNER_A, payload.a10legacy),
        tx: tx.T4,
      },
      {
        ...validatorAddedLog(HOODI_SETTER, OWNER_A, payload.a11legacy),
        tx: tx.T5,
      },
      { ...validatorAddedLog(HOODI_SETTER, OWNER_A, payload.a12), tx: tx.T5 },
      { ...validatorAddedLog(HOODI_SETTER, OWNER_C, payload.c0), tx: tx.T6 },
      {
        ...validatorAddedLog(HOODI_SETTER, OWNER_A, payload.a13badSigma),
        tx: tx.T7,
      },
    ]);
    w.priorNonce = {
      [OWNER_A.toLowerCase()]: 7,
      [OWNER_B.toLowerCase()]: 3,
      [OWNER_C.toLowerCase()]: null,
    };
    // The current nonces differ from the historical ones on purpose.
    w.headNonce = {
      [OWNER_A.toLowerCase()]: 14,
      [OWNER_B.toLowerCase()]: 4,
      [OWNER_C.toLowerCase()]: 5,
    };
    return w;
  };
  return { world, tx, payload };
};

const use = (world: World): World => {
  current = world;
  return world;
};

/** Owner A's Hoodi registry logs, in block order, per the node model. */
const nodeOrderFor = (world: World, owner: Address) =>
  [...nodeNonces(world, HOODI_SETTER).entries()]
    .filter(([, v]) => v.owner === owner)
    .map(([logIndex, v]) => ({ logIndex, nonce: v.nonce }));

beforeAll(async () => {
  await ensureBls();
  vi.stubGlobal('fetch', subgraphFetch);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  S = buildScenario();
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

beforeEach(() => {
  current = undefined;
});

// ---------------------------------------------------------------------------
// Event readers: report membership, nonce evidence and order
// ---------------------------------------------------------------------------

describe('event context nonce order: instance readers on PoP events', () => {
  it('node model order and nonces for the fixture block (counts include the rejected events)', () => {
    const world = S.world();
    expect(nodeOrderFor(world, OWNER_A)).toEqual([
      { logIndex: 0, nonce: 7 },
      { logIndex: 1, nonce: 8 },
      { logIndex: 5, nonce: 9 },
      { logIndex: 6, nonce: 10 },
      { logIndex: 7, nonce: 11 },
      { logIndex: 8, nonce: 12 },
      { logIndex: 10, nonce: 13 },
    ]);
    expect(nodeOrderFor(world, OWNER_B)).toEqual([{ logIndex: 2, nonce: 3 }]);
    expect(nodeOrderFor(world, OWNER_C)).toEqual([{ logIndex: 9, nonce: 0 }]);
  });

  it('receipt helper verifies the first receipt event with the prior-block nonce and two nonce queries', async () => {
    const world = use(S.world());
    const sdk = makeSdk({});
    const verdict = (await readReceipt(sdk, S.tx.T1)) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    expect(verdict.ownerNonce).toBe(7);
    expect(verdict.sharesPublicKeys).toEqual(
      sharePublicKeySlots(S.payload.a7.sharesData, 4),
    );
    expect(verdict.encryptedKeys).toEqual(
      ciphertextSlots(S.payload.a7.sharesData, 4),
    );
    expect(world.graph).toEqual(
      expect.arrayContaining([
        { owner: OWNER_A, block: PRIOR },
        { owner: OWNER_A },
      ]),
    );
    expect(world.graph).toHaveLength(2);
    expectReadOnly(world);
  });

  it('receipt helper counts the earlier rejected event of the same owner in another transaction (nonce order)', async () => {
    const world = use(S.world());
    const verdict = (await readReceipt(makeSdk({}), S.tx.T4)) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    expect(verdict.ownerNonce).toBe(
      nodeOrderFor(world, OWNER_A).find((x) => x.logIndex === 5)!.nonce,
    );
    expectReadOnly(world);
  });

  it('receipt helper converts ABI operator IDs above 2^32 and 2^53 losslessly (context)', async () => {
    use(S.world());
    const verdict = (await readReceipt(makeSdk({}), S.tx.T4)) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    // A rounded ID would change the proof message of the fourth operator.
    expect(BigInt(Number(BIG_IDS[3]))).not.toBe(BIG_IDS[3]);
  });

  it('receipt helper takes the owner from the event, not the wallet (context)', async () => {
    const world = use(S.world());
    const verdict = (await readReceipt(
      makeSdk({ wallet: OWNER_A }),
      S.tx.T2,
    )) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    expect(verdict.ownerNonce).toBe(3);
    expect(world.graph.every((q) => q.owner === OWNER_B)).toBe(true);
    expect(world.graph).toEqual(
      expect.arrayContaining([
        { owner: OWNER_B, block: PRIOR },
        { owner: OWNER_B },
      ]),
    );
  });

  it('receipt helper keeps parse-only output for a legacy first event in a mixed receipt (context)', async () => {
    const world = use(S.world());
    const verdict = await readReceipt(makeSdk({}), S.tx.T5);
    const direct = new KeySharesItem().buildSharesFromBytes(
      S.payload.a11legacy.sharesData,
      4,
    );
    expect(verdict).toEqual(direct);
    expect(verdict).not.toHaveProperty('status');
    expect(world.graph).toEqual([]);
    expectReadOnly(world);
  });

  it('receipt helper uses a covered historical 0 when the account had no record, even though the current nonce differs (nonce)', async () => {
    const world = use(S.world());
    const verdict = (await readReceipt(makeSdk({}), S.tx.T6)) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    expect(verdict.ownerNonce).toBe(0);
    expect(world.headNonce[OWNER_C.toLowerCase()]).toBe(5);
  });

  it('receipt helper reports an in-scope bad σ as a cryptographic failure (context)', async () => {
    use(S.world());
    const verdict = (await readReceipt(makeSdk({}), S.tx.T7)) as ReceiptVerdict;
    expect(verdict.status).toBe('invalid');
    expect(verdict.failedStep).toBe('signature');
    expect(verdict.ownerNonce).toBe(13);
    expect(verdict.reason).toMatch(/signature/);
  });

  it('receipt helper requires the configured registry contract for a PoP target (context)', async () => {
    use(S.world());
    expectUnverifiableReceipt(
      await readReceipt(makeSdk({}), S.tx.T3),
      /contract|setter/i,
    );
  });

  it('block reader reports every owner event of the block in log order with node nonces, rejected events included (order)', async () => {
    const world = use(S.world());
    const report = await readBlock(makeSdk({}), S.tx.T5, OWNER_A);
    const order = nodeOrderFor(world, OWNER_A);
    expect(report.status).toBe('invalid');
    expect(report.isValid).toBe(false);
    expect(report.ownerNonceAtBlock).toBe(7);
    expect(report.block).toBe(Number(BLOCK));
    expect(report.validations.map((v) => v.event.logIndex)).toEqual(
      order.map((x) => x.logIndex),
    );
    const byIndex = new Map(
      report.validations.map((v) => [v.event.logIndex, v.validation]),
    );
    expect(byIndex.get(0)!.isValid).toBe(true);
    expect(byIndex.get(1)!.isValid).toBe(false);
    expect(byIndex.get(1)!.failedStep).toBe('proof');
    expect(byIndex.get(1)!.operatorId).toBe(3n);
    expect(byIndex.get(5)!.isValid).toBe(true);
    expect(byIndex.get(6)!.isValid).toBe(true);
    expect(byIndex.get(6)!.failedStep).toBeUndefined();
    expect(byIndex.get(7)!.isValid).toBe(true);
    expect(byIndex.get(8)!.isValid).toBe(true);
    expect(byIndex.get(10)!.isValid).toBe(false);
    expect(byIndex.get(10)!.failedStep).toBe('signature');
    expect(report.invalids).toHaveLength(2);
    expect(world.graph).toEqual(
      expect.arrayContaining([
        { owner: OWNER_A, block: PRIOR },
        { owner: OWNER_A },
      ]),
    );
    expectReadOnly(world);
  });

  it('block reader uses the wallet owner when no owner is given (context)', async () => {
    const world = use(S.world());
    const report = await readBlock(makeSdk({ wallet: OWNER_B }), S.tx.T2);
    expect(report.status).toBe('verified');
    expect(report.isValid).toBe(true);
    expect(report.ownerNonceAtBlock).toBe(3);
    expect(report.validations.map((v) => v.event.logIndex)).toEqual([2]);
    expect(world.graph.every((q) => q.owner === OWNER_B)).toBe(true);
    expect(world.graph).toHaveLength(2);
  });

  it('block reader honors an explicit owner over the wallet for the same block, other transaction (context)', async () => {
    const world = use(S.world());
    const report = await readBlock(
      makeSdk({ wallet: OWNER_B }),
      S.tx.T2,
      OWNER_A,
    );
    expect(report.validations.map((v) => v.event.logIndex)).toEqual(
      nodeOrderFor(world, OWNER_A).map((x) => x.logIndex),
    );
    expect(world.graph.every((q) => q.owner === OWNER_A)).toBe(true);
  });

  it('block reader verifies a covered historical 0 (nonce)', async () => {
    use(S.world());
    const report = await readBlock(makeSdk({ wallet: OWNER_C }), S.tx.T6);
    expect(report.status).toBe('verified');
    expect(report.ownerNonceAtBlock).toBe(0);
  });

  it('both readers order the canonical block response when it arrives reordered (order)', async () => {
    const world = use(S.world());
    world.logsFault = (logs) => [...logs].reverse();
    const verdict = (await readReceipt(makeSdk({}), S.tx.T4)) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    expect(verdict.ownerNonce).toBe(9);
    const report = await readBlock(makeSdk({}), S.tx.T4, OWNER_A);
    expect(report.validations.map((v) => v.event.logIndex)).toEqual([
      0, 1, 5, 6, 7, 8, 10,
    ]);
  });

  it('both readers count a repeated identical log once (order)', async () => {
    const world = use(S.world());
    world.logsFault = (logs) => [...logs, ...logs.map((l) => ({ ...l }))];
    const verdict = (await readReceipt(makeSdk({}), S.tx.T4)) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    expect(verdict.ownerNonce).toBe(9);
    const report = await readBlock(makeSdk({}), S.tx.T4, OWNER_A);
    expect(report.validations).toHaveLength(7);
  });

  it('both readers exclude other registry contracts and other owners from the response (context)', async () => {
    const world = use(S.world());
    const stage = rpcLog(world, world.logs[4]);
    const otherOwner = rpcLog(world, world.logs[2]);
    world.logsFault = (logs) => [stage, otherOwner, ...logs];
    const verdict = (await readReceipt(makeSdk({}), S.tx.T4)) as ReceiptVerdict;
    expect(verdict.status).toBe('verified');
    expect(verdict.ownerNonce).toBe(9);
    const report = await readBlock(makeSdk({}), S.tx.T4, OWNER_A);
    expect(report.validations.map((v) => v.event.logIndex)).toEqual([
      0, 1, 5, 6, 7, 8, 10,
    ]);
  });

  it('a missing earlier transaction log in the response never yields a verified target (nonce)', async () => {
    // Complete earlier transactions rely on the provider's complete log
    // response; dropping one shifts the position, and σ then fails.
    const world = use(S.world());
    world.logsFault = (logs) =>
      logs.filter((l) => l.logIndex !== toHex(0) && l.logIndex !== toHex(1));
    const verdict = (await readReceipt(makeSdk({}), S.tx.T4)) as ReceiptVerdict;
    expect(verdict.status).not.toBe('verified');
  });

  it('verdicts do not depend on the clock or fork state (context)', async () => {
    const results: unknown[] = [];
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      for (const now of [
        new Date('1999-01-01T00:00:00Z'),
        new Date('2099-01-01T00:00:00Z'),
      ]) {
        vi.setSystemTime(now);
        use(S.world());
        const receipt = (await readReceipt(
          makeSdk({}),
          S.tx.T4,
        )) as ReceiptVerdict;
        use(S.world());
        const report = await readBlock(makeSdk({}), S.tx.T4, OWNER_A);
        results.push({
          receipt: receipt.status,
          nonce: receipt.ownerNonce,
          block: report.status,
          valid: report.validations.map((v) => v.validation.isValid),
        });
      }
    } finally {
      vi.useRealTimers();
    }
    expect(results[0]).toEqual(results[1]);
    expect((results[0] as { receipt: string }).receipt).toBe('verified');
  });
});

// ---------------------------------------------------------------------------
// Event readers: missing or inconsistent evidence is explicit unverifiable
// ---------------------------------------------------------------------------

type EvidenceFault = {
  name: string;
  /** Receipt-helper transaction; the block reader reads the same one. */
  tx: () => Hex;
  apply: (world: World) => void;
  reason: RegExp;
};

const dropIndex = (i: number) => (logs: RpcLog[]) =>
  logs.filter((l) => l.logIndex !== toHex(i));

const EVIDENCE_FAULTS: EvidenceFault[] = [
  {
    name: 'stale indexed head',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.head = PRIOR - 1;
    },
    reason: /indexed/i,
  },
  {
    name: 'failed indexed head request',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.failHead = true;
    },
    reason: /indexed|nonce/i,
  },
  {
    name: 'failed historical nonce request',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.failHistorical = true;
    },
    reason: /nonce/i,
  },
  {
    name: 'incomplete metadata: log without index',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.logsFault = (logs) =>
        logs.map((l) =>
          l.logIndex === toHex(5) ? { ...l, logIndex: null } : l,
        );
    },
    reason: /provenance|incomplete/i,
  },
  {
    name: 'incomplete metadata: receipt without block hash',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.receiptFault = (r) => ({ ...r, blockHash: null });
    },
    reason: /provenance|incomplete/i,
  },
  {
    name: 'missing preceding receipt log',
    tx: () => S.tx.T1,
    apply: (w) => {
      w.logsFault = dropIndex(0);
    },
    reason: /missing/i,
  },
  {
    name: 'missing later receipt log',
    tx: () => S.tx.T1,
    apply: (w) => {
      w.logsFault = dropIndex(1);
    },
    reason: /missing/i,
  },
  {
    name: 'missing target',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.logsFault = dropIndex(5);
    },
    reason: /missing/i,
  },
  {
    name: 'wrong block at the same height',
    tx: () => S.tx.T4,
    apply: (w) => {
      const other = label32('block/1000/uncle');
      w.logsFault = (logs) => logs.map((l) => ({ ...l, blockHash: other }));
    },
    reason: /block/i,
  },
  {
    name: 'removed duplicate log',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.logsFault = (logs) => [
        ...logs,
        ...logs
          .filter((l) => l.logIndex === toHex(5))
          .map((l) => ({ ...l, removed: true })),
      ];
    },
    reason: /removed/i,
  },
  {
    name: 'conflicting duplicate log',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.logsFault = (logs) => {
        const donor = logs.find((l) => l.logIndex === toHex(8))!;
        return [...logs, { ...donor, logIndex: toHex(5) }];
      };
    },
    reason: /conflict/i,
  },
  {
    name: 'removed log only',
    tx: () => S.tx.T4,
    apply: (w) => {
      w.logsFault = (logs) =>
        logs.map((l) =>
          l.logIndex === toHex(0) ? { ...l, removed: true } : l,
        );
    },
    reason: /removed/i,
  },
];

describe('event context nonce order: evidence faults are explicit unverifiable', () => {
  for (const fault of EVIDENCE_FAULTS) {
    it(`receipt helper: ${fault.name} (context)`, async () => {
      const world = use(S.world());
      fault.apply(world);
      expectUnverifiableReceipt(
        await readReceipt(makeSdk({}), fault.tx()),
        fault.reason,
      );
      expectReadOnly(world);
      // Positive control on the unchanged world.
      use(S.world());
      const ok = (await readReceipt(makeSdk({}), fault.tx())) as ReceiptVerdict;
      expect(ok.status).toBe('verified');
    });

    it(`block reader: ${fault.name} (context)`, async () => {
      const world = use(S.world());
      fault.apply(world);
      expectUnverifiableBlock(
        await readBlock(makeSdk({}), fault.tx(), OWNER_A),
        fault.reason,
      );
      expectReadOnly(world);
      use(S.world());
      const ok = await readBlock(makeSdk({}), fault.tx(), OWNER_A);
      expect(ok.status).toBe('invalid');
      expect(ok.validations).toHaveLength(7);
    });
  }

  it('block reader: a stale head is unverifiable even for a single verified event (nonce)', async () => {
    const world = use(S.world());
    world.head = PRIOR - 1;
    expectUnverifiableBlock(
      await readBlock(makeSdk({ wallet: OWNER_B }), S.tx.T2),
      /indexed/i,
    );
  });
});

// ---------------------------------------------------------------------------
// Legacy parity on the existing fixtures
// ---------------------------------------------------------------------------

describe('legacy event parity', () => {
  const LEGACY_OWNER = getAddress(legacyItem.data.ownerAddress);
  const legacyPayload: Signed = {
    sharesData: legacyItem.payload.sharesData as Hex,
    publicKey: legacyItem.payload.publicKey as Hex,
    operatorIds: legacyItem.payload.operatorIds.map(BigInt),
  };
  const legacyWorld = (setter: Address, prior: number) => {
    const w = newWorld(500n, [
      {
        ...validatorAddedLog(setter, LEGACY_OWNER, legacyPayload),
        tx: txHash('legacy'),
      },
    ]);
    w.priorNonce = { [LEGACY_OWNER.toLowerCase()]: prior };
    w.headNonce = { [LEGACY_OWNER.toLowerCase()]: prior + 1 };
    return w;
  };
  const expectedValidation = (nonce: number) =>
    new SSVKeys().validateSharesPostRegistration({
      shares: legacyPayload.sharesData,
      operatorsCount: 4,
      validatorPublicKey: legacyPayload.publicKey,
      isAccountExists: false,
      ownerAddress: LEGACY_OWNER,
      ownerNonce: nonce,
      blockNumber: 500,
    });

  for (const network of ['hoodi', 'mainnet'] as const) {
    const chain = network === 'mainnet' ? mainnet : hoodi;
    const setter =
      network === 'mainnet' ? contracts[mainnet.id].setter : HOODI_SETTER;

    it(`${network} receipt helper returns the parse-only shares of a legacy event`, async () => {
      const world = use(legacyWorld(setter, legacyItem.data.ownerNonce));
      const verdict = await readReceipt(makeSdk({ chain }), txHash('legacy'));
      expect(verdict).toEqual(
        new KeySharesItem().buildSharesFromBytes(legacyPayload.sharesData, 4),
      );
      expect(world.graph).toEqual([]);
      expectReadOnly(world);
    });

    it(`${network} block reader keeps the legacy result fields and verdict`, async () => {
      const world = use(legacyWorld(setter, legacyItem.data.ownerNonce));
      const report = await readBlock(
        makeSdk({ chain }),
        txHash('legacy'),
        LEGACY_OWNER,
      );
      expect(Object.keys(report).sort()).toEqual(
        [
          'block',
          'invalids',
          'isValid',
          'ownerNonceAtBlock',
          'validations',
        ].sort(),
      );
      expect(report.isValid).toBe(true);
      expect(report.ownerNonceAtBlock).toBe(legacyItem.data.ownerNonce);
      expect(report.block).toBe(500);
      expect(report.validations).toHaveLength(1);
      expect(report.validations[0].validation).toEqual(
        await expectedValidation(legacyItem.data.ownerNonce),
      );
      expect(report.validations[0].validation).not.toHaveProperty('failedStep');
      expect(world.graph).toEqual([{ owner: LEGACY_OWNER, block: 499 }]);
      expectReadOnly(world);
    });

    it(`${network} block reader keeps the legacy failure semantics for a wrong nonce`, async () => {
      use(legacyWorld(setter, legacyItem.data.ownerNonce + 1));
      const report = await readBlock(
        makeSdk({ chain }),
        txHash('legacy'),
        LEGACY_OWNER,
      );
      expect(report.isValid).toBe(false);
      expect(report).not.toHaveProperty('status');
      expect(report.validations[0].validation).toEqual(
        await expectedValidation(legacyItem.data.ownerNonce + 1),
      );
      expect(report.validations[0].validation.memo[0].message).toMatch(
        /^Failed to validate single shares/,
      );
    });
  }
});

// ---------------------------------------------------------------------------
// Offline validators: named network context and ordered operator IDs
// ---------------------------------------------------------------------------

type ItemSignatureData = Parameters<KeySharesItem['validateSingleShares']>[1];
type PostRegistrationArgs = Parameters<
  SSVKeys['validateSharesPostRegistration']
>[0];

// The optional context is part of both declared argument types.
const typedItemArgs: ItemSignatureData = {
  ownerAddress: OWNER_A,
  ownerNonce: 0,
  publicKey: '0x',
  pop: { operatorIds: [1, 2n], network: 'hoodi' },
};
const typedPostArgs: PostRegistrationArgs = {
  shares: '0x',
  operatorsCount: 4,
  validatorPublicKey: '0x',
  isAccountExists: false,
  ownerAddress: OWNER_A,
  ownerNonce: 0,
  blockNumber: 0,
  pop: { operatorIds: [1n], network: 'hoodi-stage' },
};

type PostResult = Awaited<
  ReturnType<SSVKeys['validateSharesPostRegistration']>
> & { failedStep?: string; operatorId?: bigint };

describe('offline validators context', () => {
  let hoodiPayload: Signed;
  let stagePayload: Signed;
  let bigPayload: Signed;
  let wrappedPayload: Signed;
  let lateBadProof: Hex;

  beforeAll(() => {
    expect(typedItemArgs.pop?.network).toBe('hoodi');
    expect(typedPostArgs.pop?.network).toBe('hoodi-stage');
    hoodiPayload = buildPoP({
      label: 'offline/hoodi',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 21,
      domain: 'hoodi',
    });
    stagePayload = buildPoP({
      label: 'offline/stage',
      ids: IDS7,
      owner: OWNER_A,
      nonce: 21,
      domain: 'hoodi-stage',
    });
    bigPayload = buildPoP({
      label: 'offline/big',
      ids: [5n, 2n ** 53n + 2n, 9n, 2n ** 63n + 1n],
      owner: OWNER_A,
      nonce: 22,
      domain: 'hoodi',
    });
    wrappedPayload = buildPoP({
      label: 'offline/wrapped',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 65537,
      domain: 'hoodi',
    });
    const donor = buildPoP({
      label: 'offline/donor',
      ids: IDS4,
      owner: OWNER_A,
      nonce: 21,
      domain: 'hoodi',
    });
    lateBadProof = withForeignLastProof(
      hoodiPayload.sharesData,
      donor.sharesData,
    );
  });

  const itemArgs = (
    p: Signed,
    nonce: number,
    pop?: unknown,
  ): ItemSignatureData =>
    ({
      ownerAddress: OWNER_A,
      ownerNonce: nonce,
      publicKey: p.publicKey,
      ...(pop === undefined ? {} : { pop }),
    }) as ItemSignatureData;
  const postArgs = (
    p: Signed,
    nonce: number,
    pop?: unknown,
    shares: Hex = p.sharesData,
    operatorsCount = p.operatorIds.length,
  ): PostRegistrationArgs =>
    ({
      shares,
      operatorsCount,
      validatorPublicKey: p.publicKey,
      isAccountExists: true,
      ownerAddress: OWNER_A,
      ownerNonce: nonce,
      blockNumber: 77,
      ...(pop === undefined ? {} : { pop }),
    }) as PostRegistrationArgs;
  const item = () => new KeySharesItem();
  const post = (args: PostRegistrationArgs) =>
    new SSVKeys().validateSharesPostRegistration(args) as Promise<PostResult>;

  it('item validator accepts complete named context and the explicit nonce (context)', async () => {
    await expect(
      item().validateSingleShares(
        hoodiPayload.sharesData,
        itemArgs(hoodiPayload, 21, { operatorIds: IDS4, network: 'hoodi' }),
      ),
    ).resolves.toBeUndefined();
    await expect(
      item().validateSingleShares(
        stagePayload.sharesData,
        itemArgs(stagePayload, 21, {
          operatorIds: IDS7.map(Number),
          network: 'hoodi-stage',
        }),
      ),
    ).resolves.toBeUndefined();
    await expect(
      item().validateSingleShares(
        bigPayload.sharesData,
        itemArgs(bigPayload, 22, {
          operatorIds: bigPayload.operatorIds,
          network: 'hoodi',
        }),
      ),
    ).resolves.toBeUndefined();
    await expect(
      item().validateSingleShares(
        wrappedPayload.sharesData,
        itemArgs(wrappedPayload, 65537, {
          operatorIds: IDS4,
          network: 'hoodi',
        }),
      ),
    ).resolves.toBeUndefined();
  });

  it('item validator identifies the PoP layout without context and names the missing context (context)', async () => {
    for (const pop of [
      undefined,
      {},
      { operatorIds: IDS4 },
      { network: 'hoodi' },
    ]) {
      const result = item().validateSingleShares(
        hoodiPayload.sharesData,
        itemArgs(hoodiPayload, 21, pop),
      );
      await expect(result).rejects.toBeInstanceOf(SSVKeysException);
      await expect(result).rejects.toThrow(/operatorIds|network|context/);
    }
  });

  it('item validator never gives σ-only success for a late bad proof (context)', async () => {
    for (const pop of [undefined, { operatorIds: IDS4, network: 'hoodi' }]) {
      await expect(
        item().validateSingleShares(
          lateBadProof,
          itemArgs(hoodiPayload, 21, pop),
        ),
      ).rejects.toBeInstanceOf(SSVKeysException);
    }
    await expect(
      item().validateSingleShares(
        lateBadProof,
        itemArgs(hoodiPayload, 21, { operatorIds: IDS4, network: 'hoodi' }),
      ),
    ).rejects.toMatchObject({ failedStep: 'proof', operatorId: 4n });
  });

  it('item validator fails closed on wrong network, reordered IDs, wrong nonce and count mismatch (context nonce order)', async () => {
    const cases: [string, Signed, number, unknown][] = [
      [
        'wrong accepted network',
        hoodiPayload,
        21,
        { operatorIds: IDS4, network: 'hoodi-stage' },
      ],
      [
        'reordered same-count IDs',
        hoodiPayload,
        21,
        { operatorIds: [2n, 1n, 3n, 4n], network: 'hoodi' },
      ],
      [
        'wrong nonce',
        hoodiPayload,
        22,
        { operatorIds: IDS4, network: 'hoodi' },
      ],
      [
        'unwrapped nonce',
        wrappedPayload,
        65538,
        { operatorIds: IDS4, network: 'hoodi' },
      ],
      [
        'count mismatch',
        hoodiPayload,
        21,
        { operatorIds: IDS7, network: 'hoodi' },
      ],
      [
        'count mismatch short',
        hoodiPayload,
        21,
        { operatorIds: [1n, 2n, 3n], network: 'hoodi' },
      ],
      [
        'unsafe JS number ID',
        bigPayload,
        22,
        { operatorIds: bigPayload.operatorIds.map(Number), network: 'hoodi' },
      ],
      [
        'ID zero',
        hoodiPayload,
        21,
        { operatorIds: [0n, 2n, 3n, 4n], network: 'hoodi' },
      ],
      [
        'ID above uint64',
        hoodiPayload,
        21,
        { operatorIds: [1n, 2n, 3n, 2n ** 64n], network: 'hoodi' },
      ],
    ];
    for (const [name, p, nonce, pop] of cases) {
      await expect(
        item().validateSingleShares(p.sharesData, itemArgs(p, nonce, pop)),
        name,
      ).rejects.toBeInstanceOf(SSVKeysException);
    }
    await expect(
      item().validateSingleShares(
        hoodiPayload.sharesData,
        itemArgs(hoodiPayload, 21, {
          operatorIds: IDS4,
          network: 'hoodi-stage',
        }),
      ),
    ).rejects.toMatchObject({ failedStep: 'proof' });
    await expect(
      item().validateSingleShares(
        hoodiPayload.sharesData,
        itemArgs(hoodiPayload, 22, { operatorIds: IDS4, network: 'hoodi' }),
      ),
    ).rejects.toMatchObject({ failedStep: 'signature' });
    // Positive control on the unchanged fixtures.
    await expect(
      item().validateSingleShares(
        hoodiPayload.sharesData,
        itemArgs(hoodiPayload, 21, { operatorIds: IDS4, network: 'hoodi' }),
      ),
    ).resolves.toBeUndefined();
  });

  it('item validator rejects free domain values and unsupported or malformed selectors (context)', async () => {
    const pops: unknown[] = [
      { operatorIds: IDS4, network: 'hoodi', chainId: 560048 },
      { operatorIds: IDS4, network: 'hoodi', contractAddress: HOODI_SETTER },
      { operatorIds: IDS4, chainId: 560048, contractAddress: HOODI_SETTER },
      {
        operatorIds: IDS4,
        network: { chainId: 560048, contractAddress: HOODI_SETTER },
      },
      { operatorIds: IDS4, network: 'mainnet' },
      { operatorIds: IDS4, network: 'holesky' },
      { operatorIds: IDS4, network: 'Hoodi' },
      { operatorIds: IDS4, network: 'hoodi ' },
      { operatorIds: IDS4, network: 560048 },
      { operatorIds: IDS4, network: null },
      { operatorIds: IDS4, network: ['hoodi'] },
      { operatorIds: '1,2,3,4', network: 'hoodi' },
      'hoodi',
      null,
    ];
    for (const pop of pops) {
      await expect(
        item().validateSingleShares(
          hoodiPayload.sharesData,
          itemArgs(hoodiPayload, 21, pop),
        ),
        JSON.stringify(pop, (_, v) => (typeof v === 'bigint' ? `${v}n` : v)),
      ).rejects.toBeInstanceOf(SSVKeysException);
    }
    await expect(
      item().validateSingleShares(
        hoodiPayload.sharesData,
        itemArgs(hoodiPayload, 21, { operatorIds: IDS4, network: 'hoodi' }),
      ),
    ).resolves.toBeUndefined();
  });

  it('item validator keeps legacy semantics and ignores deliberately invalid context (context)', async () => {
    const legacy = legacyItem.payload.sharesData;
    const base = {
      ownerAddress: legacyItem.data.ownerAddress,
      publicKey: legacyItem.data.publicKey,
    };
    for (const pop of [
      undefined,
      { operatorIds: [], network: 'mainnet' },
      { operatorIds: IDS7, network: 'bogus', chainId: 1 },
      null,
    ]) {
      await expect(
        item().validateSingleShares(legacy, {
          ...base,
          ownerNonce: legacyItem.data.ownerNonce,
          ...(pop === undefined ? {} : { pop }),
        } as ItemSignatureData),
      ).resolves.toBeUndefined();
      await expect(
        item().validateSingleShares(legacy, {
          ...base,
          ownerNonce: legacyItem.data.ownerNonce + 1,
          ...(pop === undefined ? {} : { pop }),
        } as ItemSignatureData),
      ).rejects.toMatchObject({
        name: 'SingleSharesSignatureInvalid',
        message: 'Single shares signature is invalid',
      });
    }
    await expect(
      item().validateSingleShares(legacy, {
        ...base,
        ownerNonce: -1,
        pop: { operatorIds: IDS4, network: 'hoodi' },
      } as ItemSignatureData),
    ).rejects.toBeInstanceOf(OwnerNonceFormatError);
  });

  it('item validator verifies from an owned copy of the context (context order)', async () => {
    const ids = [...IDS4];
    const pop = { operatorIds: ids, network: 'hoodi' };
    const pending = item().validateSingleShares(
      hoodiPayload.sharesData,
      itemArgs(hoodiPayload, 21, pop),
    );
    ids.reverse();
    pop.network = 'hoodi-stage';
    await expect(pending).resolves.toBeUndefined();
  });

  it('post-registration validator accepts complete named context with the caller nonce (context)', async () => {
    const result = await post(
      postArgs(hoodiPayload, 21, { operatorIds: IDS4, network: 'hoodi' }),
    );
    expect(result.isValid).toBe(true);
    expect(result.isSharesValid).toBe(true);
    expect(result.memo).toEqual([]);
    expect(result.sharesPublicKeys).toEqual(
      sharePublicKeySlots(hoodiPayload.sharesData, 4),
    );
    expect(result.encryptedKeys).toEqual(
      ciphertextSlots(hoodiPayload.sharesData, 4),
    );
    expect(result.failedStep).toBeUndefined();
    expect(result.operatorId).toBeUndefined();
    const stage = await post(
      postArgs(stagePayload, 21, {
        operatorIds: IDS7,
        network: 'hoodi-stage',
      }),
    );
    expect(stage.isValid).toBe(true);
    const big = await post(
      postArgs(bigPayload, 22, {
        operatorIds: bigPayload.operatorIds,
        network: 'hoodi',
      }),
    );
    expect(big.isValid).toBe(true);
  });

  it('post-registration validator fails closed with the failed step and operator (context nonce order)', async () => {
    const cases: [string, PostRegistrationArgs, string, bigint | undefined][] =
      [
        ['missing context', postArgs(hoodiPayload, 21), 'context', undefined],
        [
          'missing operatorIds',
          postArgs(hoodiPayload, 21, { network: 'hoodi' }),
          'context',
          undefined,
        ],
        [
          'missing network',
          postArgs(hoodiPayload, 21, { operatorIds: IDS4 }),
          'context',
          undefined,
        ],
        [
          'count disagreement',
          postArgs(hoodiPayload, 21, { operatorIds: IDS7, network: 'hoodi' }),
          'context',
          undefined,
        ],
        [
          'free domain',
          postArgs(hoodiPayload, 21, {
            operatorIds: IDS4,
            network: 'hoodi',
            chainId: 560048,
          }),
          'context',
          undefined,
        ],
        [
          'unsupported selector',
          postArgs(hoodiPayload, 21, { operatorIds: IDS4, network: 'mainnet' }),
          'context',
          undefined,
        ],
        [
          'malformed selector',
          postArgs(hoodiPayload, 21, { operatorIds: IDS4, network: 7 }),
          'context',
          undefined,
        ],
        [
          'unsafe JS number ID',
          postArgs(bigPayload, 22, {
            operatorIds: bigPayload.operatorIds.map(Number),
            network: 'hoodi',
          }),
          'context',
          undefined,
        ],
        [
          'wrong nonce',
          postArgs(hoodiPayload, 20, { operatorIds: IDS4, network: 'hoodi' }),
          'signature',
          undefined,
        ],
        [
          'wrong accepted network',
          postArgs(hoodiPayload, 21, {
            operatorIds: IDS4,
            network: 'hoodi-stage',
          }),
          'proof',
          1n,
        ],
        [
          'late bad proof',
          postArgs(
            hoodiPayload,
            21,
            { operatorIds: IDS4, network: 'hoodi' },
            lateBadProof,
          ),
          'proof',
          4n,
        ],
      ];
    for (const [name, args, step, operatorId] of cases) {
      const result = await post(args);
      expect(result.isValid, name).toBe(false);
      expect(result.failedStep, name).toBe(step);
      expect(result.operatorId, name).toBe(operatorId);
      expect(result.memo.length, name).toBe(1);
      expect(result.memo[0].blockNumber, name).toBe(77);
    }
    const missing = await post(postArgs(hoodiPayload, 21));
    expect(`${missing.memo[0].message} ${missing.memo[0].data}`).toMatch(
      /operatorIds|network|context/,
    );
    const reordered = await post(
      postArgs(hoodiPayload, 21, {
        operatorIds: [1n, 3n, 2n, 4n],
        network: 'hoodi',
      }),
    );
    expect(reordered.isValid).toBe(false);
    expect(['reconstruction', 'proof']).toContain(reordered.failedStep);
  });

  it('post-registration validator keeps legacy results and ignores deliberately invalid context (context)', async () => {
    const legacy = {
      shares: legacyItem.payload.sharesData,
      operatorsCount: 4,
      validatorPublicKey: legacyItem.data.publicKey,
      isAccountExists: false,
      ownerAddress: legacyItem.data.ownerAddress,
      blockNumber: 9,
    };
    for (const nonce of [
      legacyItem.data.ownerNonce,
      legacyItem.data.ownerNonce + 1,
    ]) {
      const plain = await post({ ...legacy, ownerNonce: nonce });
      expect(plain).not.toHaveProperty('failedStep');
      for (const pop of [
        { operatorIds: [], network: 'mainnet' },
        { operatorIds: IDS7, network: 'bogus', chainId: 1 },
      ]) {
        const withContext = await post({
          ...legacy,
          ownerNonce: nonce,
          pop,
        } as unknown as PostRegistrationArgs);
        expect(withContext).toEqual(plain);
      }
    }
    expect((await post({ ...legacy, ownerNonce: 1 })).isValid).toBe(true);
    // A length that fits neither layout keeps the existing extraction error.
    const bad = await post({ ...legacy, ownerNonce: 1, shares: '0x1234' });
    expect(bad.isValid).toBe(false);
    expect(bad.isSharesValid).toBe(false);
    expect(bad.memo[0].message).toBe('Can not extract shares from bytes');
  });
});

// ---------------------------------------------------------------------------
// Seeded sweep
// ---------------------------------------------------------------------------

/** mulberry32, unsigned 32-bit seed. */
const prng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('event context nonce order seeded sweep', () => {
  it('seeded sweep context nonce order seed 0x53535650: sizes, layouts, context and nonce bands through both readers and the offline validator', async () => {
    const rand = prng(SEED);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
    const sizes = [4, 7, 10, 13] as const;
    const layouts = ['pop', 'legacy'] as const;
    const contexts = ['matched', 'mismatched'] as const;
    const bands = ['below', 'wrapped'] as const;
    const covered = new Set<string>();
    const readers = { receipt: 0, block: 0, offline: 0 };

    for (const n of sizes) {
      for (const layout of layouts) {
        for (const context of contexts) {
          for (const band of bands) {
            const cell = `${n}/${layout}/${context}/${band}`;
            // Distinct ascending IDs, some above 2^53.
            const ids: bigint[] = [];
            let next = BigInt(1 + Math.floor(rand() * 50));
            for (let i = 0; i < n; i += 1) {
              ids.push(next);
              next += BigInt(1 + Math.floor(rand() * 1000));
              if (rand() < 0.15) next += 2n ** 53n;
            }
            const before = Math.floor(rand() * 3);
            const prior =
              band === 'below'
                ? Math.floor(rand() * 60000)
                : 65536 - before + Math.floor(rand() * 2);
            const domain: DomainName = pick(['hoodi', 'hoodi-stage']);
            const setter = DOMAINS[domain].contract;
            const targetNonce = prior + before;
            if (band === 'wrapped') {
              expect(targetNonce).toBeGreaterThanOrEqual(65536);
            }
            // A PoP mismatch is the other registry or an off-by-one nonce; σ
            // of the legacy layout binds no domain, so its mismatch is the
            // nonce.
            const mismatch =
              context === 'matched'
                ? 'none'
                : layout === 'legacy'
                  ? 'nonce'
                  : pick(['domain', 'nonce'] as const);
            const signDomain: DomainName =
              mismatch === 'domain'
                ? domain === 'hoodi'
                  ? 'hoodi-stage'
                  : 'hoodi'
                : domain;
            const signNonce =
              mismatch === 'nonce' ? targetNonce + 1 : targetNonce;
            const target =
              layout === 'pop'
                ? buildPoP({
                    label: `sweep/${cell}`,
                    ids,
                    owner: OWNER_A,
                    nonce: signNonce,
                    domain: signDomain,
                  })
                : buildLegacy({
                    label: `sweep/${cell}`,
                    ids,
                    owner: OWNER_A,
                    nonce: signNonce,
                  });
            expect(hexToBytes(target.sharesData).length).toBe(
              layout === 'pop' ? popLength(n) : legacyLength(n),
            );
            const earlier = Array.from({ length: before }, (_, k) =>
              buildPoP({
                label: `sweep/${cell}/earlier/${k}`,
                ids: IDS4,
                owner: OWNER_A,
                nonce: prior + k,
                domain,
              }),
            );
            const number = 2000n + BigInt(covered.size);
            const tx = txHash(`sweep/${cell}`);
            const logs = [
              ...earlier.map((p, k) => ({
                ...validatorAddedLog(setter, OWNER_A, p),
                tx: txHash(`sweep/${cell}/earlier/${k}`),
              })),
              { ...validatorAddedLog(setter, OWNER_A, target), tx },
            ];
            // Shuffle the response order; the readers must sort it.
            const world = () => {
              const w = newWorld(number, logs);
              w.priorNonce = { [OWNER_A.toLowerCase()]: prior };
              w.headNonce = { [OWNER_A.toLowerCase()]: prior + 99 };
              w.logsFault = (l) => [...l].sort(() => (rand() < 0.5 ? -1 : 1));
              return w;
            };
            const expectNonce = nodeNonces(world(), setter).get(before)!.nonce;
            expect(expectNonce).toBe(targetNonce);
            const sdk = () => makeSdk({ setter });

            // Receipt helper.
            let w = use(world());
            const verdict = await readReceipt(sdk(), tx);
            if (layout === 'legacy') {
              expect(verdict, cell).toEqual(
                new KeySharesItem().buildSharesFromBytes(target.sharesData, n),
              );
            } else if (context === 'matched') {
              expect((verdict as ReceiptVerdict).status, cell).toBe('verified');
              expect((verdict as ReceiptVerdict).ownerNonce, cell).toBe(
                targetNonce,
              );
            } else {
              expect((verdict as ReceiptVerdict).status, cell).toBe('invalid');
              expect((verdict as ReceiptVerdict).failedStep, cell).toBe(
                mismatch === 'domain' ? 'proof' : 'signature',
              );
            }
            expectReadOnly(w);
            readers.receipt += 1;

            // Block reader.
            w = use(world());
            const report = await readBlock(sdk(), tx, OWNER_A);
            const last = report.validations[report.validations.length - 1];
            expect(report.validations, cell).toHaveLength(before + 1);
            expect(last.event.logIndex, cell).toBe(before);
            expect(last.validation.isValid, cell).toBe(context === 'matched');
            expect(
              report.validations
                .slice(0, before)
                .every((v) => v.validation.isValid),
              cell,
            ).toBe(true);
            expect(report.isValid, cell).toBe(context === 'matched');
            expect(report.ownerNonceAtBlock, cell).toBe(prior);
            if (layout === 'pop' && context === 'mismatched') {
              expect(last.validation.failedStep, cell).toBe(
                mismatch === 'domain' ? 'proof' : 'signature',
              );
            }
            expectReadOnly(w);
            readers.block += 1;

            // Offline post-registration validator with the named network.
            const offline = (await new SSVKeys().validateSharesPostRegistration(
              {
                shares: target.sharesData,
                operatorsCount: n,
                validatorPublicKey: target.publicKey,
                isAccountExists: true,
                ownerAddress: OWNER_A,
                ownerNonce: targetNonce,
                blockNumber: Number(number),
                pop: { operatorIds: ids, network: domain },
              } as PostRegistrationArgs,
            )) as PostResult;
            expect(offline.isValid, cell).toBe(context === 'matched');
            readers.offline += 1;

            covered.add(cell);
          }
        }
      }
    }
    expect(covered.size).toBe(
      sizes.length * layouts.length * contexts.length * bands.length,
    );
    expect(readers).toEqual({ receipt: 32, block: 32, offline: 32 });
  });
});

// ---------------------------------------------------------------------------
// Receipt provenance and the declared owner nonce type
// ---------------------------------------------------------------------------

type ReceiptLogRecord = Record<string, unknown>;
const mapReceiptLogs =
  (edit: (log: ReceiptLogRecord) => ReceiptLogRecord) =>
  (r: Record<string, unknown>) => ({
    ...r,
    logs: (r.logs as ReceiptLogRecord[]).map(edit),
  });

/** Faults on owner C's single-event transaction; the request names T6. */
const PROVENANCE_FAULTS: {
  name: string;
  apply: (w: World) => void;
  reason: RegExp;
  /** The block the faulty receipt names, when it differs from its logs. */
  receiptBlock?: bigint;
}[] = [
  {
    name: 'the receipt names another transaction than its logs',
    apply: (w) => {
      w.receiptFault = (r) => ({ ...r, transactionHash: S.tx.T3 });
    },
    reason: /provenance/i,
  },
  {
    name: 'the receipt and its logs name another transaction than the request',
    apply: (w) => {
      w.receiptFault = (r) =>
        mapReceiptLogs((l) => ({ ...l, transactionHash: S.tx.T3 }))({
          ...r,
          transactionHash: S.tx.T3,
        });
    },
    reason: /provenance|conflict/i,
  },
  {
    name: 'a receipt log names another block hash than the receipt',
    apply: (w) => {
      w.receiptFault = mapReceiptLogs((l) => ({
        ...l,
        blockHash: label32('block/1000/uncle'),
      }));
    },
    reason: /provenance|belongs/i,
  },
  {
    name: 'a receipt log names another block number than the receipt',
    apply: (w) => {
      w.receiptFault = mapReceiptLogs((l) => ({
        ...l,
        blockNumber: toHex(BLOCK + 1n),
      }));
    },
    reason: /provenance/i,
  },
  {
    name: 'the receipt names another block hash than its logs',
    apply: (w) => {
      w.receiptFault = (r) => ({
        ...r,
        blockHash: label32('block/1000/uncle'),
      });
    },
    reason: /provenance|belongs/i,
  },
  {
    name: 'the receipt names another block number than its logs',
    apply: (w) => {
      w.receiptFault = (r) => ({ ...r, blockNumber: toHex(BLOCK + 1n) });
    },
    reason: /provenance|missing/i,
    receiptBlock: BLOCK + 1n,
  },
  {
    name: 'a receipt log without its transaction hash',
    apply: (w) => {
      w.receiptFault = mapReceiptLogs((l) => ({ ...l, transactionHash: null }));
    },
    reason: /provenance/i,
  },
  {
    name: 'a receipt log without its block hash',
    apply: (w) => {
      w.receiptFault = mapReceiptLogs((l) => ({ ...l, blockHash: null }));
    },
    reason: /provenance/i,
  },
  {
    name: 'a receipt log without its block number',
    apply: (w) => {
      w.receiptFault = mapReceiptLogs((l) => ({ ...l, blockNumber: null }));
    },
    reason: /provenance/i,
  },
];

type ClusterReport = Awaited<
  ReturnType<SSVSDK['clusters']['validateSharesPostRegistration']>
>;

/**
 * Reads the owner nonce through the declared result type only: a number
 * on every status except unverifiable, where it is absent.
 */
const declaredNonces = (report: ClusterReport) => {
  const seen: Record<string, number | undefined> = {};
  if (report.status === 'verified') {
    const n: number = report.ownerNonceAtBlock;
    seen.verified = n;
  }
  if (report.status === 'invalid') {
    const n: number = report.ownerNonceAtBlock;
    seen.invalid = n;
  }
  if (report.status !== 'unverifiable') {
    const n: number = report.ownerNonceAtBlock;
    seen.proven = n;
  } else {
    // @ts-expect-error an unverifiable result carries no owner nonce
    const n: number = report.ownerNonceAtBlock;
    seen.unverifiable = n;
  }
  return seen;
};

describe('event context nonce order: receipt provenance binds the request, receipt and logs', () => {
  for (const fault of PROVENANCE_FAULTS) {
    it(`receipt helper: ${fault.name} (context)`, async () => {
      const world = use(S.world());
      fault.apply(world);
      expectUnverifiableReceipt(
        await readReceipt(makeSdk({}), S.tx.T6),
        fault.reason,
      );
      expectReadOnly(world);
      use(S.world());
      const ok = (await readReceipt(makeSdk({}), S.tx.T6)) as ReceiptVerdict;
      expect(ok.status).toBe('verified');
      expect(ok.ownerNonce).toBe(0);
    });

    it(`block reader: ${fault.name} (context)`, async () => {
      const world = use(S.world());
      fault.apply(world);
      const report = await readBlock(makeSdk({}), S.tx.T6, OWNER_C);
      if (fault.receiptBlock === undefined) {
        expectUnverifiableBlock(report, fault.reason);
      } else {
        // The report names the block of the receipt it was given.
        expectUnverifiableBlock(
          { ...report, block: Number(world.number) },
          fault.reason,
        );
        expect(report.block).toBe(Number(fault.receiptBlock));
      }
      expectReadOnly(world);
      use(S.world());
      const ok = await readBlock(makeSdk({}), S.tx.T6, OWNER_C);
      expect(ok.status).toBe('verified');
      expect(ok.ownerNonceAtBlock).toBe(0);
    });
  }

  it('block reader result types the owner nonce as a number unless unverifiable (nonce)', async () => {
    use(S.world());
    const verified = await makeSdk({
      wallet: OWNER_C,
    }).clusters.validateSharesPostRegistration({ txHash: S.tx.T6 });
    expect(declaredNonces(verified)).toEqual({ verified: 0, proven: 0 });

    use(S.world());
    const invalid = await makeSdk({}).clusters.validateSharesPostRegistration({
      txHash: S.tx.T4,
      ownerAddress: OWNER_A,
    });
    expect(declaredNonces(invalid)).toEqual({ invalid: 7, proven: 7 });

    const world = use(S.world());
    world.head = PRIOR - 1;
    const unverifiable = await makeSdk({
      wallet: OWNER_B,
    }).clusters.validateSharesPostRegistration({ txHash: S.tx.T2 });
    const seen = declaredNonces(unverifiable);
    expect(seen).toHaveProperty('unverifiable', undefined);
    expect(Object.keys(seen)).toEqual(['unverifiable']);
  });
});

// ---------------------------------------------------------------------------
// Receipt status, removed receipt logs and isolated provenance checks
// ---------------------------------------------------------------------------

/** Each fault isolates one evidence rule; the unchanged world is the control. */
const RECEIPT_STATE_FAULTS: {
  name: string;
  tx: () => Hex;
  owner: Address;
  apply: (w: World) => void;
  reason: RegExp;
  /** Block reader verdict on the unchanged world. */
  blockControl: 'verified' | 'invalid';
}[] = [
  {
    name: 'a receipt log marked removed',
    tx: () => S.tx.T6,
    owner: OWNER_C,
    apply: (w) => {
      w.receiptFault = mapReceiptLogs((l) => ({ ...l, removed: true }));
    },
    reason: /removed/i,
    blockControl: 'verified',
  },
  {
    name: 'a reverted receipt that still carries its logs',
    tx: () => S.tx.T6,
    owner: OWNER_C,
    apply: (w) => {
      w.receiptFault = (r) => ({ ...r, status: '0x0' });
    },
    reason: /status|revert/i,
    blockControl: 'verified',
  },
  {
    name: 'the provider answers with the consistent receipt of another transaction',
    tx: () => S.tx.T6,
    owner: OWNER_C,
    apply: (w) => {
      const other = receiptOf(S.world(), S.tx.T2)!;
      w.receiptFault = () => other;
    },
    reason: /provenance/i,
    blockControl: 'verified',
  },
  {
    name: 'an earlier owner log of another transaction names another block',
    tx: () => S.tx.T4,
    owner: OWNER_A,
    apply: (w) => {
      w.logsFault = (logs) =>
        logs.map((l) =>
          l.logIndex === toHex(0)
            ? { ...l, blockHash: label32('block/1000/uncle') }
            : l,
        );
    },
    reason: /block/i,
    blockControl: 'invalid',
  },
  {
    name: 'the receipt log and the response agree on another transaction than the receipt',
    tx: () => S.tx.T6,
    owner: OWNER_C,
    apply: (w) => {
      w.receiptFault = mapReceiptLogs((l) => ({
        ...l,
        transactionHash: S.tx.T3,
      }));
      w.logsFault = (logs) =>
        logs.map((l) =>
          l.logIndex === toHex(9) ? { ...l, transactionHash: S.tx.T3 } : l,
        );
    },
    reason: /provenance/i,
    blockControl: 'verified',
  },
];

describe('event context nonce order: receipt status, removed receipt logs and isolated provenance', () => {
  for (const fault of RECEIPT_STATE_FAULTS) {
    it(`receipt helper: ${fault.name} (context)`, async () => {
      const world = use(S.world());
      fault.apply(world);
      expectUnverifiableReceipt(
        await readReceipt(makeSdk({}), fault.tx()),
        fault.reason,
      );
      expectReadOnly(world);
      use(S.world());
      const ok = (await readReceipt(makeSdk({}), fault.tx())) as ReceiptVerdict;
      expect(ok.status).toBe('verified');
    });

    it(`block reader: ${fault.name} (context)`, async () => {
      const world = use(S.world());
      fault.apply(world);
      expectUnverifiableBlock(
        await readBlock(makeSdk({}), fault.tx(), fault.owner),
        fault.reason,
      );
      expectReadOnly(world);
      use(S.world());
      const ok = await readBlock(makeSdk({}), fault.tx(), fault.owner);
      expect(ok.status).toBe(fault.blockControl);
      expect(typeof ok.ownerNonceAtBlock).toBe('number');
    });
  }
});
