/**
 * Checks: both registration routes gate the exact batch they would send.
 *
 * Oracles, all outside the SDK code under test:
 * - the agreed registration rules: PoP batch caps 65/40/28/20
 *   for 4/7/10/13 operators; a legacy item or a bare legacy-length payload
 *   anywhere in a call refuses the call with a message naming 1.1.0 and sends
 *   nothing; metadata-bearing inputs are fully verified against the
 *   instance's chain ID and setter and the effective registering owner; a
 *   mainnet instance refuses registration with 1.1.0 while its other
 *   operations work;
 * - the agreed checks before dispatch: bare entries get supported domain,
 *   count and cap, exact PoP layout and hex, a 48-byte validator key and the
 *   same ascending operator IDs across the batch; metadata cannot fall back
 *   to bare, nor can a PoP-layout item with owner and nonce but no domain;
 *   the wallet caller owns a send, the raw route uses the explicit
 *   owner, then the wallet; the outbound batch is the checked snapshot;
 * - the setter ABI (`src/abi`, unchanged by PoP support) and viem's
 *   `encodeFunctionData`/`decodeFunctionData` for the expected calldata, plus
 *   a selector computed here from the function signature text;
 * - the node network table (the generation tests' oracle).
 *
 * Every wallet and public client runs over a local spy transport: it records
 * each JSON-RPC request and answers only `eth_chainId`, `eth_call` and
 * `eth_sendTransaction` locally. No request leaves the process.
 *
 * Seeded sweep: unsigned seed 0x53535650 picks source, position, batch size
 * and pool members for every declared route × committee size × fault cell;
 * coverage of every cell, source and position is asserted.
 */
import {
  generateKeyPairSync,
  createCipheriv,
  createHash,
  pbkdf2Sync,
  randomBytes,
} from 'node:crypto';
import {
  bytesToHex,
  createPublicClient,
  createWalletClient,
  custom,
  decodeFunctionData,
  encodeFunctionData,
  getAddress,
  hexToBytes,
  keccak256,
  toBytes,
  toHex,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { mainnet } from 'viem/chains';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { MainnetV4SetterABI } from '@/abi/mainnet/v4/setter';
import {
  contracts,
  createContractInteractions,
  hoodi,
  registerValidatorsByClusterSizeLimits,
  type ConfigReturnType,
} from '@/config';
import {
  registerValidators,
  registerValidatorsRawData,
} from '@/libs/cluster/methods/register-validators';
import { KeyShares } from '@/libs/ssv-keys/KeyShares/KeyShares';
import { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import { SharePoPVerificationError } from '@/libs/ssv-keys/share-pop';
import { createShares } from '@/libs/ssv-keys/share-pop/create';
import { ShareMetadataError } from '@/libs/ssv-keys/share-pop/metadata';
import { ShareNetworkError } from '@/libs/ssv-keys/share-pop/networks';
import { validateSharesPreRegistration } from '@/libs/utils/methods/keyshares';
import { mockFetchedOperators } from '@/mock';
import validLegacyFile from '@/mock/keyshares/valid_keyshares.json';
import { SSVSDK } from '@/sdk';

// ---------------------------------------------------------------------------
// Constants and independent helpers
// ---------------------------------------------------------------------------

const SEED = 0x53535650;
const popLength = (n: number) => 96 + 400 * n;
const legacyLength = (n: number) => 96 + 304 * n;

/** PoP batch caps per cluster size. */
const CAPS = { 4: 65, 7: 40, 10: 28, 13: 20 } as const;
type Size = keyof typeof CAPS;
const SIZES: Size[] = [4, 7, 10, 13];

/** Node network configuration. */
const HOODI = getAddress('0x58410Bef803ECd7E63B23664C586A6DB72DAf59c');
const STAGE = getAddress('0xc07B3E9671f884FDa67E1e7D43d952E0e1369fd8');
const MAINNET = getAddress('0xDD9BC35aE942eF0cFa76930954a156B3fF30a4E1');
const WRONG_SETTER = getAddress('0x5e77e75e77e75e77e75e77e75e77e75e77e70001');

/** The wallet account; also the owner of the legacy fixture file. */
const WALLET = getAddress(validLegacyFile.shares[0].data.ownerAddress);
const SAFE = getAddress('0x5afe5afe5afe5afe5afe5afe5afe5afe5afe0001');
const OTHER = getAddress('0x81592c3de184a3e2c0dcb5a261bc107bfa91f494');
const TX_HASH = `0x${'ab'.repeat(32)}` as Hex;

const SIG_SINGLE =
  'registerValidator(bytes,uint64[],bytes,(uint32,uint64,uint64,bool,uint256))';
const SIG_BULK =
  'bulkRegisterValidator(bytes[],uint64[],bytes[],(uint32,uint64,uint64,bool,uint256))';
const selectorOf = (signature: string) =>
  keccak256(toBytes(signature)).slice(0, 10);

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

const secretFor = (label: string): Hex => {
  const bytes = keccak256(toBytes(`cp4/${label}`), 'bytes');
  bytes[0] = 0x1f;
  return bytesToHex(bytes);
};

/** Deterministic filler bytes (structural fixtures only). */
const filler = (label: string, length: number): Hex => {
  const out = new Uint8Array(length);
  let block = keccak256(toBytes(`cp4/filler/${label}`), 'bytes');
  for (let i = 0; i < length; i += 1) {
    if (i % 32 === 0 && i > 0) block = keccak256(block, 'bytes');
    out[i] = block[i % 32];
  }
  return bytesToHex(out);
};

const flipByte = (hex: string, offset: number): Hex => {
  const bytes = hexToBytes(hex as Hex);
  bytes[offset] ^= 0x01;
  return bytesToHex(bytes);
};

/** Replace proof π_i of `hex` (n operators) with π_i of `donor`. */
const swapProof = (hex: string, donor: string, n: number, i: number): Hex => {
  const bytes = hexToBytes(hex as Hex);
  const from = hexToBytes(donor as Hex);
  const offset = 96 + 304 * n + 96 * i;
  bytes.set(from.subarray(offset, offset + 96), offset);
  return bytesToHex(bytes);
};

// 13 RSA operators: the four mock operators plus nine generated keys.
const extraKeys = Array.from({ length: 9 }, () =>
  Buffer.from(
    generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    }).publicKey,
  ).toString('base64'),
);
const ALL_OPERATORS = [
  ...mockFetchedOperators.map((o) => ({
    id: Number(o.id),
    operatorKey: o.publicKey,
  })),
  ...[400, 401, 402, 403, 404, 405, 406, 407, 4294967311].map((id, k) => ({
    id,
    operatorKey: extraKeys[k],
  })),
];
const operatorsFor = (n: Size) => ALL_OPERATORS.slice(0, n);
const idsFor = (n: Size) => operatorsFor(n).map((o) => o.id);

type Network = 'hoodi' | 'hoodi-stage';
const create = (
  label: string,
  n: Size,
  nonce: number,
  owner: string = WALLET,
  network: Network = 'hoodi',
) =>
  createShares({
    validatorSecretKey: secretFor(label),
    operators: operatorsFor(n),
    ownerAddress: owner,
    nonce,
    network,
  });

type Payload = {
  sharesData: string;
  publicKey: string;
  operatorIds: number[];
  registration?: Record<string, unknown>;
};
const bareOf = (item: KeySharesItem): Payload => ({
  sharesData: item.payload.sharesData,
  publicKey: item.payload.publicKey,
  operatorIds: [...item.payload.operatorIds],
});
/** Generated-payload form (with `registration` metadata) of a verified item. */
const payloadOf = (item: KeySharesItem): Payload => ({
  ...bareOf(item),
  registration: {
    ownerAddress: item.data.ownerAddress as string,
    ownerNonce: item.data.ownerNonce as number,
    chainId: item.data.chainId as number,
    contractAddress: item.data.contractAddress as string,
  },
});
/** A fresh item instance with the same fields (no verification record). */
const cloneItem = (item: KeySharesItem): KeySharesItem => {
  const copy = new KeySharesItem();
  copy.data.update({
    ownerAddress: item.data.ownerAddress as string,
    ownerNonce: item.data.ownerNonce as number,
    publicKey: item.data.publicKey as string,
    operators: item.data.operators?.map((o) => ({
      id: o.id,
      operatorKey: o.operatorKey,
    })),
    chainId: item.data.chainId,
    contractAddress: item.data.contractAddress,
  });
  copy.payload.update(bareOf(item));
  return copy;
};
/** A structurally legacy item (payload of legacy length) for size n. */
const legacyItemFor = (n: Size, label: string): KeySharesItem => {
  const item = new KeySharesItem();
  item.payload.update({
    publicKey: filler(`${label}/pk`, 48),
    operatorIds: idsFor(n),
    sharesData: filler(`${label}/sd`, legacyLength(n)),
  });
  return item;
};
const legacyBareFor = (n: Size, label: string): Payload => ({
  publicKey: filler(`${label}/pk`, 48),
  operatorIds: idsFor(n),
  sharesData: filler(`${label}/sd`, legacyLength(n)),
});

/** EIP-2335 v4 keystore (PBKDF2-SHA256, AES-128-CTR, SHA-256 checksum). */
const makeKeystore = (secret: Hex, password: string): string => {
  const salt = randomBytes(32);
  const iv = randomBytes(16);
  const dk = pbkdf2Sync(Buffer.from(password), salt, 16, 32, 'sha256');
  const cipher = createCipheriv('aes-128-ctr', dk.subarray(0, 16), iv);
  const message = Buffer.concat([
    cipher.update(Buffer.from(secret.slice(2), 'hex')),
    cipher.final(),
  ]);
  const checksum = createHash('sha256')
    .update(Buffer.concat([dk.subarray(16, 32), message]))
    .digest('hex');
  return JSON.stringify({
    crypto: {
      kdf: {
        function: 'pbkdf2',
        params: {
          dklen: 32,
          c: 16,
          prf: 'hmac-sha256',
          salt: salt.toString('hex'),
        },
        message: '',
      },
      checksum: { function: 'sha256', params: {}, message: checksum },
      cipher: {
        function: 'aes-128-ctr',
        params: { iv: iv.toString('hex') },
        message: message.toString('hex'),
      },
    },
    description: 'cp4 synthetic keystore',
    pubkey: '',
    path: 'm/12381/3600/0/0/0',
    uuid: '00000000-0000-4000-8000-000000000004',
    version: 4,
  });
};

// ---------------------------------------------------------------------------
// Spy harness: real contract writer and encoder over a local transport
// ---------------------------------------------------------------------------

type Domain = 'hoodi' | 'hoodi-stage' | 'mainnet' | 'wrong-setter';
type Rpc = { method: string; params?: unknown };
/** Subgraph-shaped cluster returned by the lookup when it exists. */
const API_CLUSTER = {
  validatorCount: '3',
  networkFeeIndex: '7',
  index: '9',
  active: true,
  balance: '1000',
};
const EMPTY_TUPLE = {
  validatorCount: 0,
  networkFeeIndex: 0n,
  index: 0n,
  active: true,
  balance: 0n,
};
const EXISTING_TUPLE = {
  validatorCount: 3,
  networkFeeIndex: 7n,
  index: 9n,
  active: true,
  balance: 1000n,
};

const harness = (
  opts: {
    domain?: Domain;
    wallet?: boolean;
    existing?: boolean;
    onLookup?: () => void;
    nonce?: number;
    size?: Size;
  } = {},
) => {
  const domain = opts.domain ?? 'hoodi';
  const chain = domain === 'mainnet' ? mainnet : hoodi;
  const addresses =
    domain === 'mainnet'
      ? contracts[mainnet.id]
      : {
          ...contracts[hoodi.id],
          setter:
            domain === 'hoodi-stage'
              ? STAGE
              : domain === 'wrong-setter'
                ? WRONG_SETTER
                : HOODI,
        };
  const requests: Rpc[] = [];
  const transport = custom({
    request: async ({
      method,
      params,
    }: {
      method: string;
      params?: unknown;
    }) => {
      requests.push({ method, params });
      if (method === 'eth_chainId') return toHex(chain.id);
      if (method === 'eth_call') return '0x';
      if (method === 'eth_sendTransaction') return TX_HASH;
      throw new Error(`spy transport: unexpected ${method}`);
    },
  });
  const publicClient = createPublicClient({
    chain,
    transport,
  }) as unknown as PublicClient;
  const walletClient =
    opts.wallet === false
      ? undefined
      : (createWalletClient({
          account: WALLET,
          chain,
          transport,
        }) as unknown as WalletClient);
  const contract = createContractInteractions({
    walletClient,
    publicClient,
    addresses,
  });
  const encodeSingle = vi.spyOn(
    contract.ssv.write.registerValidator,
    'getTransactionData',
  );
  const encodeBulk = vi.spyOn(
    contract.ssv.write.bulkRegisterValidator,
    'getTransactionData',
  );
  (
    contract.ssv.read as unknown as Record<string, unknown>
  ).getValidatorsPerOperatorLimit = vi.fn().mockResolvedValue(1000);
  const size = opts.size ?? 4;
  const getCluster = vi.fn(async (lookup: { id: string }) => {
    expect(typeof lookup.id).toBe('string');
    opts.onLookup?.();
    return { blockNumber: 1, cluster: opts.existing ? API_CLUSTER : null };
  });
  const api = {
    getCluster,
    getOwnerNonce: vi
      .fn()
      .mockResolvedValue({ blockNumber: 1, nonce: opts.nonce ?? 0 }),
    getValidator: vi
      .fn()
      .mockResolvedValue({ blockNumber: 1, validator: null }),
    getOperators: vi.fn().mockResolvedValue({
      blockNumber: 1,
      operators: operatorsFor(size).map((o) => ({
        id: String(o.id),
        publicKey: o.operatorKey,
        validatorCount: '0',
        isPrivate: false,
        whitelisted: [],
        whitelistedContract: '0x0000000000000000000000000000000000000000',
      })),
    }),
  };
  const config = {
    chain,
    publicClient,
    walletClient,
    contract,
    api,
    contractAddresses: addresses,
    subgraph: { client: {}, endpoint: '' },
    rest: { endpoint: '' },
    beacon: { endpoint: undefined },
  } as unknown as ConfigReturnType;
  const sends = () =>
    requests
      .filter((r) => r.method === 'eth_sendTransaction')
      .map((r) => (r.params as Record<string, string>[])[0]);
  const calls = () =>
    requests
      .filter((r) => r.method === 'eth_call')
      .map((r) => (r.params as Record<string, string>[])[0]);
  const expectNoSideEffects = () => {
    expect(requests).toEqual([]);
    expect(encodeSingle).not.toHaveBeenCalled();
    expect(encodeBulk).not.toHaveBeenCalled();
    expect(getCluster).not.toHaveBeenCalled();
  };
  return {
    config,
    api,
    requests,
    sends,
    calls,
    getCluster,
    encodeSingle,
    encodeBulk,
    expectNoSideEffects,
    setter: addresses.setter,
  };
};
type Harness = ReturnType<typeof harness>;

/** Independent expected calldata for a batch (ABI + viem, not the SDK writer). */
const expectedCalldata = (
  entries: { publicKey: string; sharesData: string }[],
  operatorIds: number[],
  cluster: typeof EMPTY_TUPLE = EMPTY_TUPLE,
): Hex => {
  const ids = operatorIds.map(BigInt);
  const data =
    entries.length === 1
      ? encodeFunctionData({
          abi: MainnetV4SetterABI,
          functionName: 'registerValidator',
          args: [
            entries[0].publicKey as Hex,
            ids,
            entries[0].sharesData as Hex,
            cluster,
          ],
        })
      : encodeFunctionData({
          abi: MainnetV4SetterABI,
          functionName: 'bulkRegisterValidator',
          args: [
            entries.map((e) => e.publicKey as Hex),
            ids,
            entries.map((e) => e.sharesData as Hex),
            cluster,
          ],
        });
  return data.toLowerCase() as Hex;
};

/**
 * Checks actual calldata against the fixtures: selector from the signature
 * text, exact bytes against the independent encoding, then each decoded
 * field (keys, IDs, PoP byte length, cluster).
 */
const checkCalldata = (
  actual: string,
  entries: { publicKey: string; sharesData: string }[],
  operatorIds: number[],
  cluster: typeof EMPTY_TUPLE = EMPTY_TUPLE,
) => {
  const data = actual.toLowerCase() as Hex;
  expect(data.slice(0, 10)).toBe(
    selectorOf(entries.length === 1 ? SIG_SINGLE : SIG_BULK),
  );
  expect(data).toBe(expectedCalldata(entries, operatorIds, cluster));
  const decoded = decodeFunctionData({ abi: MainnetV4SetterABI, data });
  const args = decoded.args as unknown as [
    Hex | Hex[],
    bigint[],
    Hex | Hex[],
    typeof EMPTY_TUPLE,
  ];
  const keys = ([] as Hex[]).concat(args[0]);
  const shares = ([] as Hex[]).concat(args[2]);
  expect(keys.map((k) => k.toLowerCase())).toEqual(
    entries.map((e) => e.publicKey.toLowerCase()),
  );
  expect(shares.map((s) => s.toLowerCase())).toEqual(
    entries.map((e) => e.sharesData.toLowerCase()),
  );
  for (const s of shares) {
    expect(hexToBytes(s).length).toBe(popLength(operatorIds.length));
  }
  expect(args[1]).toEqual(operatorIds.map(BigInt));
  expect(args[3]).toEqual(cluster);
};

/** Send-route effects: one simulation and one send of the exact calldata. */
const expectSent = (
  h: Harness,
  entries: { publicKey: string; sharesData: string }[],
  operatorIds: number[],
  opts: { value?: bigint; cluster?: typeof EMPTY_TUPLE } = {},
) => {
  const sends = h.sends();
  expect(sends).toHaveLength(1);
  const [tx] = sends;
  expect(getAddress(tx.from)).toBe(WALLET);
  expect(getAddress(tx.to)).toBe(h.setter);
  expect(BigInt(tx.value ?? '0x0')).toBe(opts.value ?? 0n);
  checkCalldata(tx.data, entries, operatorIds, opts.cluster);
  const calls = h.calls();
  expect(calls).toHaveLength(1);
  expect(calls[0].data.toLowerCase()).toBe(tx.data.toLowerCase());
  expect(h.encodeSingle).not.toHaveBeenCalled();
  expect(h.encodeBulk).not.toHaveBeenCalled();
};

const clusterIdOf = (owner: string, ids: number[]) =>
  `${owner.toLowerCase()}-${ids.join('-')}`;

const fields = (x: KeySharesItem | Payload) => {
  const p = 'payload' in x ? x.payload : x;
  return { publicKey: p.publicKey, sharesData: p.sharesData };
};

type Route = 'send' | 'raw';
const ROUTES: Route[] = ['send', 'raw'];
/** Calls one route; the raw route passes `owner` (undefined: wallet fallback). */
const callRoute = (
  h: Harness,
  route: Route,
  keyshares: unknown[],
  owner?: Address,
  depositAmount?: bigint,
) =>
  route === 'send'
    ? registerValidators(h.config, {
        args: {
          keyshares: keyshares as KeySharesItem[],
          ...(depositAmount === undefined ? {} : { depositAmount }),
        },
      })
    : registerValidatorsRawData(h.config, {
        args: {
          keyshares: keyshares as KeySharesItem[],
          ...(owner === undefined ? {} : { ownerAddress: owner }),
        },
      });

/** Asserts the route's positive effects for an accepted batch. */
const expectDelivered = async (
  h: Harness,
  route: Route,
  result: unknown,
  entries: { publicKey: string; sharesData: string }[],
  operatorIds: number[],
  owner: string = WALLET,
  opts: { value?: bigint; cluster?: typeof EMPTY_TUPLE } = {},
) => {
  expect(h.getCluster).toHaveBeenCalledTimes(1);
  expect(h.getCluster).toHaveBeenCalledWith({
    id: clusterIdOf(owner, operatorIds),
  });
  if (route === 'send') {
    expect(result).toMatchObject({ hash: TX_HASH });
    expectSent(h, entries, operatorIds, opts);
  } else {
    expect(h.requests).toEqual([]);
    checkCalldata(result as string, entries, operatorIds, opts.cluster);
    const encoder = entries.length === 1 ? h.encodeSingle : h.encodeBulk;
    expect(encoder).toHaveBeenCalledTimes(1);
  }
};

/** A rejected call: the error matches and nothing was looked up, encoded or sent. */
const expectRejected = async (
  h: Harness,
  call: Promise<unknown>,
  matcher: RegExp | (new (...args: never[]) => Error),
) => {
  const error = await call.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(Error);
  if (matcher instanceof RegExp) {
    expect((error as Error).message).toMatch(matcher);
  } else {
    expect(error).toBeInstanceOf(matcher);
  }
  h.expectNoSideEffects();
  return error as Error;
};

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Per size: cap + 1 verified hoodi items for the wallet owner. */
const pools = {} as Record<Size, KeySharesItem[]>;
/** Per size: a hoodi item for another owner, and a stage item for the wallet. */
const otherOwner = {} as Record<Size, KeySharesItem>;
const stageItems = {} as Record<Size, KeySharesItem>;
let safeItems: KeySharesItem[] = [];
let stageBatch: KeySharesItem[] = [];
let legacyItems: KeySharesItem[] = [];
/** Generated payloads from `sdk.utils.generateKeyShares` on a Hoodi instance. */
let generated: Payload[] = [];
let generatedSafe: Payload[] = [];
const NONCE_BASE: Record<Size, number> = {
  4: 100,
  // Crosses the 16-bit wrap inside the batch.
  7: 65520,
  10: 7,
  13: 300,
};

beforeAll(async () => {
  for (const n of SIZES) {
    pools[n] = [];
    for (let i = 0; i <= CAPS[n]; i += 1) {
      pools[n].push(await create(`pool-${n}-${i}`, n, NONCE_BASE[n] + i));
    }
    otherOwner[n] = await create(`other-${n}`, n, 5, OTHER);
    stageItems[n] = await create(`stage-${n}`, n, 5, WALLET, 'hoodi-stage');
  }
  safeItems = await Promise.all(
    [0, 1, 2].map((k) => create(`safe-${k}`, 4, 70 + k, SAFE)),
  );
  stageBatch = await Promise.all(
    [0, 1, 2].map((k) =>
      create(`stage-batch-${k}`, 4, 40 + k, WALLET, 'hoodi-stage'),
    ),
  );
  legacyItems = (await KeyShares.fromJson(validLegacyFile)).list();
  expect(legacyItems.length).toBeGreaterThan(2);

  const h = harness();
  const sdk = new SSVSDK(h.config);
  const password = 'cp4-password';
  const keystore = (labels: string[]) =>
    labels.map((l) => makeKeystore(secretFor(l), password));
  const operators = operatorsFor(4);
  generated = (await sdk.utils.generateKeyShares({
    keystore: keystore(['gen-0', 'gen-1', 'gen-2']),
    keystorePassword: password,
    operatorKeys: operators.map((o) => o.operatorKey),
    operatorIds: operators.map((o) => o.id),
    ownerAddress: WALLET,
    nonce: 65535,
  })) as unknown as Payload[];
  generatedSafe = (await sdk.utils.generateKeyShares({
    keystore: keystore(['gen-safe-0', 'gen-safe-1']),
    keystorePassword: password,
    operatorKeys: operators.map((o) => o.operatorKey),
    operatorIds: operators.map((o) => o.id),
    ownerAddress: SAFE,
    nonce: 12,
  })) as unknown as Payload[];
  // Fixture sanity against the oracles.
  expect(h.requests).toEqual([]);
  for (const n of SIZES) {
    for (const item of pools[n]) {
      expect(hexToBytes(item.payload.sharesData as Hex).length).toBe(
        popLength(n),
      );
      expect(item.payload.operatorIds).toEqual(idsFor(n));
    }
  }
  expect(generated.map((p) => p.registration)).toEqual(
    [65535, 65536, 65537].map((ownerNonce) => ({
      ownerAddress: WALLET,
      ownerNonce,
      chainId: 560048,
      contractAddress: HOODI,
    })),
  );
  expect(
    legacyItems.every(
      (i) => hexToBytes(i.payload.sharesData as Hex).length === legacyLength(4),
    ),
  ).toBe(true);
}, 180_000);

const four = () => pools[4].slice(0, 3);
const IDS4 = () => idsFor(4);

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

describe('registration limit', () => {
  it('limit: the cluster size limits table is 65/40/28/20', () => {
    expect({ ...registerValidatorsByClusterSizeLimits }).toEqual({
      4: 65,
      7: 40,
      10: 28,
      13: 20,
    });
  });

  for (const n of SIZES) {
    for (const route of ROUTES) {
      it(`limit: ${n} operators, ${route}: verified batch at the cap ${CAPS[n]} is delivered exactly, cap + 1 is refused with nothing sent`, async () => {
        const atCap = pools[n].slice(0, CAPS[n]);
        const h = harness({ size: n });
        const result = await callRoute(h, route, atCap);
        await expectDelivered(h, route, result, atCap.map(fields), idsFor(n));

        const over = harness({ size: n });
        await expectRejected(
          over,
          callRoute(over, route, pools[n]),
          new RegExp(
            `You can't register more than ${CAPS[n]} validators in a single transaction`,
          ),
        );
      });

      it(`limit: ${n} operators, ${route}: bare PoP batch at the cap passes the structural checks, cap + 1 is refused`, async () => {
        const bare = pools[n].map(bareOf);
        const h = harness({ size: n });
        const result = await callRoute(h, route, bare.slice(0, CAPS[n]));
        await expectDelivered(
          h,
          route,
          result,
          bare.slice(0, CAPS[n]),
          idsFor(n),
        );
        const over = harness({ size: n });
        await expectRejected(
          over,
          callRoute(over, route, bare),
          new RegExp(`You can't register more than ${CAPS[n]} validators`),
        );
      });
    }
  }

  it('limit: a bad last item in a batch at the cap fails the whole batch (4 operators, both routes)', async () => {
    for (const route of ROUTES) {
      const atCap = pools[4].slice(0, 65).map(cloneItem);
      const last = atCap[64];
      last.payload.sharesData = swapProof(
        last.payload.sharesData,
        pools[4][65].payload.sharesData,
        4,
        3,
      );
      const h = harness();
      const error = await expectRejected(
        h,
        callRoute(h, route, atCap),
        SharePoPVerificationError,
      );
      expect((error as SharePoPVerificationError).failedStep).toBe('proof');
      expect((error as SharePoPVerificationError).operatorId).toBe(
        BigInt(IDS4()[3]),
      );
      // Positive control on the unchanged fixture.
      const ok = harness();
      const result = await callRoute(ok, route, pools[4].slice(0, 65));
      await expectDelivered(
        ok,
        route,
        result,
        pools[4].slice(0, 65).map(fields),
        IDS4(),
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------

describe('registration layout', () => {
  const LEGACY_1_1_0 = /legacy[\s\S]*1\.1\.0/i;

  for (const route of ROUTES) {
    it(`layout: ${route}: a legacy item anywhere in the batch refuses with 1.1.0 and sends nothing`, async () => {
      const batches = [
        [legacyItems[0]],
        [legacyItems[0], ...four()],
        [four()[0], legacyItems[1], four()[1]],
        [...four(), legacyItems[2]],
        legacyItems.slice(0, 3),
      ];
      for (const batch of batches) {
        const h = harness();
        await expectRejected(h, callRoute(h, route, batch), LEGACY_1_1_0);
      }
      // Other sizes with a structurally legacy item at the end.
      for (const n of [7, 10, 13] as Size[]) {
        const h = harness({ size: n });
        await expectRejected(
          h,
          callRoute(h, route, [pools[n][0], legacyItemFor(n, `l-${n}`)]),
          LEGACY_1_1_0,
        );
      }
      const ok = harness();
      await expectDelivered(
        ok,
        route,
        await callRoute(ok, route, four()),
        four().map(fields),
        IDS4(),
      );
    });

    it(`layout: ${route}: a bare legacy-length payload anywhere in the batch refuses with 1.1.0 and sends nothing`, async () => {
      const legacyBare = legacyItems.map(bareOf);
      const bare = four().map(bareOf);
      const batches: unknown[][] = [
        [legacyBare[0]],
        [legacyBare[0], ...bare],
        [bare[0], legacyBare[1], bare[1]],
        [...four(), legacyBare[2]],
        [payloadOf(four()[0]), legacyBare[0]],
      ];
      for (const batch of batches) {
        const h = harness();
        await expectRejected(h, callRoute(h, route, batch), LEGACY_1_1_0);
      }
      for (const n of [7, 10, 13] as Size[]) {
        const h = harness({ size: n });
        await expectRejected(
          h,
          callRoute(h, route, [
            bareOf(pools[n][0]),
            legacyBareFor(n, `lb-${n}`),
          ]),
          LEGACY_1_1_0,
        );
      }
      const ok = harness();
      await expectDelivered(
        ok,
        route,
        await callRoute(ok, route, bare),
        bare,
        IDS4(),
      );
    });

    it(`layout: ${route}: an empty batch is refused`, async () => {
      const h = harness();
      await expectRejected(
        h,
        callRoute(h, route, []),
        /at least one keyshares/,
      );
    });

    it(`layout: ${route}: bare structural checks reject wrong length, hex, key width and operator IDs`, async () => {
      const [a, b] = four().map(bareOf);
      const n = 4;
      const cases: [string, unknown[], RegExp][] = [
        [
          'PoP length + 1',
          [a, { ...b, sharesData: `${b.sharesData}00` }],
          /fit neither the legacy nor the PoP layout/,
        ],
        [
          'PoP length - 1',
          [a, { ...b, sharesData: b.sharesData.slice(0, -2) }],
          /fit neither the legacy nor the PoP layout/,
        ],
        [
          'odd hex',
          [a, { ...b, sharesData: `${b.sharesData}0` }],
          /fit neither the legacy nor the PoP layout/,
        ],
        [
          'non-hex',
          [a, { ...b, sharesData: `0x${'zz'.repeat(popLength(n))}` }],
          /fit neither the legacy nor the PoP layout/,
        ],
        [
          'no 0x',
          [a, { ...b, sharesData: b.sharesData.slice(2) }],
          /fit neither the legacy nor the PoP layout/,
        ],
        [
          '47-byte key',
          [a, { ...b, publicKey: b.publicKey.slice(0, -2) }],
          /publicKey is not a 48-byte/,
        ],
        [
          '49-byte key',
          [a, { ...b, publicKey: `${b.publicKey}00` }],
          /publicKey is not a 48-byte/,
        ],
        [
          'non-hex key',
          [a, { ...b, publicKey: `0x${'zz'.repeat(48)}` }],
          /publicKey is not a 48-byte/,
        ],
        [
          'key without 0x',
          [a, { ...b, publicKey: b.publicKey.slice(2) }],
          /publicKey is not a 48-byte/,
        ],
        [
          'reordered IDs',
          [a, { ...b, operatorIds: [...b.operatorIds].reverse() }],
          /operator IDs/,
        ],
        [
          'other IDs, same count',
          [a, { ...b, operatorIds: [...b.operatorIds.slice(0, 3), 999] }],
          /operator IDs/,
        ],
        [
          'IDs not ascending in every entry',
          [
            { ...a, operatorIds: [...a.operatorIds].reverse() },
            { ...b, operatorIds: [...b.operatorIds].reverse() },
          ],
          /operator IDs/,
        ],
        [
          'duplicate ID',
          [{ ...a, operatorIds: [378, 378, 381, 382] }],
          /operator IDs/,
        ],
        ['zero ID', [{ ...a, operatorIds: [0, 379, 381, 382] }], /operator ID/],
        [
          'fractional ID',
          [{ ...a, operatorIds: [378.5, 379, 381, 382] }],
          /operator ID/,
        ],
        [
          'unsafe ID',
          [{ ...a, operatorIds: [378, 379, 381, 2 ** 53 + 2] }],
          /operator ID/,
        ],
        [
          'string ID',
          [{ ...a, operatorIds: ['378', 379, 381, 382] }],
          /operator ID/,
        ],
        [
          'different count later',
          [a, { ...bareOf(pools[7][0]) }],
          /operator IDs/,
        ],
        ['not an object', [a, null], /keyshares entry 1/i],
      ];
      for (const [name, batch, matcher] of cases) {
        const h = harness();
        const error = await expectRejected(
          h,
          callRoute(h, route, batch),
          matcher,
        ).catch((e) => {
          throw new Error(`${name}: ${String(e)}`);
        });
        expect(error, name).toBeInstanceOf(Error);
      }
      for (const ids of [
        [378, 379, 381],
        [378, 379, 381, 382, 400],
      ]) {
        const h = harness();
        await expectRejected(
          h,
          callRoute(h, route, [{ ...a, operatorIds: ids }]),
          /Invalid number of operators in keyshares/,
        );
      }
      const ok = harness();
      await expectDelivered(
        ok,
        route,
        await callRoute(ok, route, [a, b]),
        [a, b],
        IDS4(),
      );
    });

    it(`layout: ${route}: mixed metadata-bearing and bare PoP entries are each checked; one bad metadata entry fails the whole batch`, async () => {
      const [x, y, z] = four();
      const mixed = [x, bareOf(y), payloadOf(z)];
      const h = harness();
      await expectDelivered(
        h,
        route,
        await callRoute(h, route, mixed),
        mixed.map(fields),
        IDS4(),
      );

      const bad = payloadOf(z);
      bad.sharesData = swapProof(bad.sharesData, x.payload.sharesData, 4, 0);
      const r = harness();
      const error = await expectRejected(
        r,
        callRoute(r, route, [x, bareOf(y), bad]),
        SharePoPVerificationError,
      );
      expect((error as SharePoPVerificationError).failedStep).toBe('proof');
      expect((error as SharePoPVerificationError).operatorId).toBe(
        BigInt(IDS4()[0]),
      );
    });

    it(`layout: ${route}: metadata never falls back to bare (missing domain and partial envelopes)`, async () => {
      const [x, y] = four();
      const noChain = cloneItem(y);
      delete (noChain.data as unknown as Record<string, unknown>).chainId;
      const noContract = cloneItem(y);
      delete (noContract.data as unknown as Record<string, unknown>)
        .contractAddress;
      const ownerOnly = new KeySharesItem();
      ownerOnly.data.update({ ownerAddress: WALLET, ownerNonce: 101 });
      ownerOnly.payload.update(bareOf(y));
      const nonceOnly = new KeySharesItem();
      nonceOnly.data.update({ ownerNonce: 101 });
      nonceOnly.payload.update(bareOf(y));
      const undefinedChain = cloneItem(y);
      (undefinedChain.data as unknown as Record<string, unknown>).chainId =
        undefined;
      const reg = payloadOf(y).registration!;
      const partialPayloads: Payload[] = [
        { ...bareOf(y), registration: { ...reg, contractAddress: undefined } },
        {
          ...bareOf(y),
          registration: Object.fromEntries(
            Object.entries(reg).filter(([key]) => key !== 'chainId'),
          ),
        },
        { ...bareOf(y), registration: undefined },
        { ...bareOf(y), registration: { ...reg, ownerNonce: '101' } },
      ];
      for (const entry of [
        noChain,
        noContract,
        ownerOnly,
        nonceOnly,
        undefinedChain,
        ...partialPayloads,
      ]) {
        const h = harness();
        await expectRejected(
          h,
          callRoute(h, route, [x, entry]),
          ShareMetadataError,
        );
      }
      const ok = harness();
      await expectDelivered(
        ok,
        route,
        await callRoute(ok, route, [x, y]),
        [x, y].map(fields),
        IDS4(),
      );
    });
  }
});

// ---------------------------------------------------------------------------
// Routing (domain, mainnet, owner)
// ---------------------------------------------------------------------------

describe('registration routing', () => {
  for (const route of ROUTES) {
    it(`routing: ${route}: a hoodi chain instance with a setter outside the table refuses every input`, async () => {
      for (const batch of [four(), four().map(bareOf), four().map(payloadOf)]) {
        const h = harness({ domain: 'wrong-setter' });
        const error = await expectRejected(
          h,
          callRoute(h, route, batch),
          ShareNetworkError,
        );
        expect(error.message).toMatch(/not a share network/);
      }
    });

    it(`routing: ${route}: stage shares Hoodi's chain ID but proofs bind the setter`, async () => {
      // Stage items on a stage instance are delivered.
      const s = harness({ domain: 'hoodi-stage' });
      await expectDelivered(
        s,
        route,
        await callRoute(s, route, stageBatch),
        stageBatch.map(fields),
        IDS4(),
      );
      // Hoodi items on a stage instance and stage items on a Hoodi instance fail.
      for (const [domain, batch] of [
        ['hoodi-stage', four()],
        ['hoodi', stageBatch],
        ['hoodi', [four()[0], stageItems[4]]],
        ['hoodi-stage', four().map(payloadOf)],
      ] as [Domain, KeySharesItem[] | Payload[]][]) {
        const h = harness({ domain });
        await expectRejected(
          h,
          callRoute(h, route, batch),
          /was signed for chain 560048 and contract/,
        );
      }
      // A recorded domain edited to the instance's own pair fails cryptographically.
      const relabelled = cloneItem(stageBatch[0]);
      relabelled.data.contractAddress = HOODI;
      const r = harness();
      const error = await expectRejected(
        r,
        callRoute(r, route, [relabelled]),
        SharePoPVerificationError,
      );
      expect((error as SharePoPVerificationError).failedStep).toBe('proof');
      const relabelledPayload = payloadOf(stageBatch[0]);
      relabelledPayload.registration!.contractAddress = HOODI;
      const rp = harness();
      await expectRejected(
        rp,
        callRoute(rp, route, [relabelledPayload]),
        SharePoPVerificationError,
      );
      // Bare entries on stage: structural only.
      const b = harness({ domain: 'hoodi-stage' });
      await expectDelivered(
        b,
        route,
        await callRoute(b, route, four().map(bareOf)),
        four().map(bareOf),
        IDS4(),
      );
    });

    it(`routing: ${route}: a mainnet instance refuses registration with 1.1.0 for every input and sends nothing`, async () => {
      const inputs: unknown[][] = [
        four(),
        four().map(bareOf),
        four().map(payloadOf),
        [legacyItems[0]],
        legacyItems.map(bareOf).slice(0, 2),
      ];
      for (const batch of inputs) {
        const h = harness({ domain: 'mainnet' });
        const error = await expectRejected(
          h,
          callRoute(h, route, batch),
          ShareNetworkError,
        );
        expect(error.message).toMatch(/1\.1\.0/);
        expect(error.message).toMatch(/mainnet/);
      }
    });
  }

  it('routing: other mainnet operations still work on the same mainnet instance', async () => {
    const h = harness({ domain: 'mainnet' });
    const sdk = new SSVSDK(h.config);
    const recipient = getAddress('0x0000000000000000000000000000000000000fee');
    const result = await sdk.clusters.setFeeRecipient({ args: { recipient } });
    expect(result).toMatchObject({ hash: TX_HASH });
    const [tx] = h.sends();
    expect(getAddress(tx.to)).toBe(MAINNET);
    expect(tx.data.toLowerCase()).toBe(
      encodeFunctionData({
        abi: MainnetV4SetterABI,
        functionName: 'setFeeRecipientAddress',
        args: [recipient],
      }).toLowerCase(),
    );
    // And the registration refusal on the same instance sends nothing more.
    const before = h.requests.length;
    await expect(
      sdk.clusters.registerValidators({ args: { keyshares: four() } }),
    ).rejects.toThrow(/1\.1\.0/);
    expect(h.requests.length).toBe(before);
    // Raw encoding of another mainnet operation works too.
    const raw =
      h.config.contract.ssv.write.setFeeRecipientAddress.getTransactionData({
        recipientAddress: recipient,
      });
    expect(raw.toLowerCase()).toBe(tx.data.toLowerCase());
  });

  it('routing: send uses the wallet caller as owner; raw uses the explicit owner, then the wallet', async () => {
    // Send: wallet-owned items are delivered.
    const s = harness();
    await expectDelivered(
      s,
      'send',
      await callRoute(s, 'send', four(), undefined, 7n),
      four().map(fields),
      IDS4(),
      WALLET,
      { value: 7n },
    );
    // Send ignores an ownerAddress argument: Safe items fail against the wallet.
    const sSafe = harness();
    await expectRejected(
      sSafe,
      registerValidators(sSafe.config, {
        args: { keyshares: safeItems, ownerAddress: SAFE },
      }),
      /not the registering owner/,
    );
    // Raw with explicit Safe owner.
    const rSafe = harness({ existing: true });
    await expectDelivered(
      rSafe,
      'raw',
      await callRoute(rSafe, 'raw', safeItems, SAFE),
      safeItems.map(fields),
      IDS4(),
      SAFE,
      { cluster: EXISTING_TUPLE },
    );
    const rSafeGen = harness();
    await expectDelivered(
      rSafeGen,
      'raw',
      await callRoute(rSafeGen, 'raw', generatedSafe, SAFE),
      generatedSafe.map(fields),
      IDS4(),
      SAFE,
    );
    // Raw explicit Safe with wallet-owned items fails, and the reverse.
    for (const [batch, owner] of [
      [four(), SAFE],
      [safeItems, undefined],
      [generatedSafe, undefined],
      [generated, SAFE],
      [[otherOwner[4]], undefined],
    ] as [unknown[], Address | undefined][]) {
      const h = harness();
      await expectRejected(
        h,
        callRoute(h, 'raw', batch, owner),
        /not the registering owner/,
      );
    }
    // Raw wallet fallback.
    const rWallet = harness();
    await expectDelivered(
      rWallet,
      'raw',
      await callRoute(rWallet, 'raw', four()),
      four().map(fields),
      IDS4(),
      WALLET,
    );
    // No wallet: the send route needs one; the raw route needs an owner.
    const noWallet = harness({ wallet: false });
    await expectRejected(
      noWallet,
      callRoute(noWallet, 'send', four()),
      /walletClient with account is required/,
    );
    const noOwner = harness({ wallet: false });
    await expectRejected(
      noOwner,
      callRoute(noOwner, 'raw', four()),
      /ownerAddress is required/,
    );
    const explicitNoWallet = harness({ wallet: false });
    await expectDelivered(
      explicitNoWallet,
      'raw',
      await callRoute(explicitNoWallet, 'raw', safeItems, SAFE),
      safeItems.map(fields),
      IDS4(),
      SAFE,
    );
    // Bare entries carry no owner claim: the explicit owner selects the cluster.
    const bare = harness();
    await expectDelivered(
      bare,
      'raw',
      await callRoute(bare, 'raw', four().map(bareOf), SAFE),
      four().map(bareOf),
      IDS4(),
      SAFE,
    );
  });
});

// ---------------------------------------------------------------------------
// Sources × routes against independent calldata
// ---------------------------------------------------------------------------

describe('registration sources', () => {
  type Source = 'item' | 'generated';
  const SOURCES: Source[] = ['item', 'generated'];
  const batchOf = (source: Source): (KeySharesItem | Payload)[] =>
    source === 'item' ? four() : generated;

  for (const source of SOURCES) {
    for (const route of ROUTES) {
      it(`${source} ${route}: single and bulk through the SDK instance match the independent calldata`, async () => {
        for (const take of [1, 3]) {
          const batch = batchOf(source).slice(0, take);
          const expected = batch.map(fields);
          for (const existing of [false, true]) {
            const h = harness({ existing });
            const sdk = new SSVSDK(h.config);
            const result =
              route === 'send'
                ? await sdk.clusters.registerValidators({
                    args: {
                      keyshares: batch as KeySharesItem[],
                      depositAmount: 5n,
                    },
                  })
                : await sdk.clusters.registerValidatorsRawData({
                    args: { keyshares: batch as KeySharesItem[] },
                  });
            await expectDelivered(h, route, result, expected, IDS4(), WALLET, {
              value: 5n,
              cluster: existing ? EXISTING_TUPLE : EMPTY_TUPLE,
            });
          }
        }
      });

      it(`${source} ${route}: after pre-registration (with its freshness check), the available entries are delivered exactly`, async () => {
        const batch = batchOf(source);
        const firstNonce =
          source === 'item'
            ? (batch[0] as KeySharesItem).data.ownerNonce!
            : ((batch[0] as Payload).registration!.ownerNonce as number);
        const h = harness({ nonce: firstNonce });
        const sdk = new SSVSDK(h.config);
        const checked = await sdk.utils.validateSharesPreRegistration({
          keyshares: batch as never,
          operatorIds: IDS4().map(String),
        });
        expect(checked.available).toHaveLength(batch.length);
        expect(checked.unverified).toHaveLength(0);
        expect(h.api.getOwnerNonce).toHaveBeenCalledWith({ owner: WALLET });
        const result =
          route === 'send'
            ? await sdk.clusters.registerValidators({
                args: { keyshares: checked.available },
              })
            : await sdk.clusters.registerValidatorsRawData({
                args: { keyshares: checked.available },
              });
        await expectDelivered(h, route, result, batch.map(fields), IDS4());
        // The returned items carry their metadata: a pre-registration result
        // for another owner still fails registration.
        const other = harness({ nonce: 5 });
        const otherChecked = await validateSharesPreRegistration(other.config, {
          keyshares: [otherOwner[4]] as never,
          operatorIds: IDS4().map(String),
          ownerAddress: OTHER,
        });
        expect(otherChecked.available).toHaveLength(1);
        other.getCluster.mockClear();
        await expectRejected(
          other,
          callRoute(other, 'raw', otherChecked.available),
          /not the registering owner/,
        );
      });
    }
  }

  for (const route of ROUTES) {
    it(`bare ${route}: bare payloads composed through pre-registration stay structural and are delivered`, async () => {
      const bare = four().map(bareOf);
      const h = harness();
      const checked = await validateSharesPreRegistration(h.config, {
        keyshares: bare as never,
        operatorIds: IDS4().map(String),
      });
      expect(checked.unverified).toHaveLength(3);
      const result = await callRoute(h, route, checked.available);
      await expectDelivered(h, route, result, bare, IDS4());
    });

    it(`negative ${route}: partial metadata, a corrupt later proof and a wrong recorded owner or domain send nothing, for both sources`, async () => {
      const items = four();
      const payloads = generated;
      const controls: [
        string,
        unknown[],
        RegExp | (new (...a: never[]) => Error),
      ][] = [];
      // Partial metadata.
      const partialItem = cloneItem(items[2]);
      delete (partialItem.data as unknown as Record<string, unknown>)
        .contractAddress;
      controls.push([
        'item partial',
        [items[0], items[1], partialItem],
        ShareMetadataError,
      ]);
      const partialPayload = {
        ...payloads[2],
        registration: { ...payloads[2].registration },
      };
      delete partialPayload.registration.chainId;
      controls.push([
        'payload partial',
        [payloads[0], payloads[1], partialPayload],
        ShareMetadataError,
      ]);
      // Corrupt later proof (valid point, wrong message).
      const badItem = cloneItem(items[2]);
      badItem.payload.sharesData = swapProof(
        badItem.payload.sharesData,
        items[0].payload.sharesData,
        4,
        2,
      );
      controls.push([
        'item later proof',
        [items[0], items[1], badItem],
        SharePoPVerificationError,
      ]);
      const badPayload = {
        ...payloads[2],
        sharesData: swapProof(
          payloads[2].sharesData,
          payloads[0].sharesData,
          4,
          2,
        ),
      };
      controls.push([
        'payload later proof',
        [payloads[0], payloads[1], badPayload],
        SharePoPVerificationError,
      ]);
      // Flipped byte in the last proof.
      const flipped = {
        ...payloads[2],
        sharesData: flipByte(payloads[2].sharesData, popLength(4) - 1),
      };
      controls.push([
        'payload flipped byte',
        [payloads[0], payloads[1], flipped],
        SharePoPVerificationError,
      ]);
      // Wrong recorded owner.
      controls.push([
        'item other owner',
        [items[0], otherOwner[4]],
        /not the registering owner/,
      ]);
      const ownerEdited = cloneItem(items[1]);
      ownerEdited.data.ownerAddress = OTHER;
      controls.push([
        'item owner edited',
        [items[0], ownerEdited],
        /not the registering owner/,
      ]);
      controls.push([
        'payload other owner',
        [payloads[0], generatedSafe[0]],
        /not the registering owner/,
      ]);
      // Recorded owner relabelled to the wallet for a Safe payload: σ fails.
      const relabelled = {
        ...generatedSafe[0],
        registration: {
          ...generatedSafe[0].registration,
          ownerAddress: WALLET,
        },
      };
      controls.push([
        'payload owner relabelled',
        [relabelled],
        SharePoPVerificationError,
      ]);
      // Wrong recorded domain.
      controls.push([
        'item stage domain',
        [items[0], stageItems[4]],
        /was signed for chain/,
      ]);
      const chainEdited = {
        ...payloads[1],
        registration: { ...payloads[1].registration, chainId: 1 },
      };
      controls.push([
        'payload chain edited',
        [payloads[0], chainEdited],
        /was signed for chain/,
      ]);
      const nonceEdited = {
        ...payloads[1],
        registration: { ...payloads[1].registration, ownerNonce: 7 },
      };
      controls.push([
        'payload nonce edited',
        [payloads[0], nonceEdited],
        SharePoPVerificationError,
      ]);
      const itemNonceEdited = cloneItem(items[1]);
      itemNonceEdited.data.ownerNonce = 7;
      controls.push([
        'item nonce edited',
        [items[0], itemNonceEdited],
        SharePoPVerificationError,
      ]);

      for (const [name, batch, matcher] of controls) {
        const h = harness();
        await expectRejected(h, callRoute(h, route, batch), matcher).catch(
          (e) => {
            throw new Error(`${name}: ${String(e)}`);
          },
        );
        // Positive control on the unchanged fixture after every negative one.
        const okBatch = name.startsWith('item') ? items : payloads;
        const ok = harness();
        await expectDelivered(
          ok,
          route,
          await callRoute(ok, route, okBatch),
          okBatch.map(fields),
          IDS4(),
        );
      }
    });

    it(`mutation ${route}: a caller mutation during the cluster lookup never alters the delivered calldata`, async () => {
      type Mutate = (batch: unknown[]) => void;
      const donors = pools[4].slice(10, 13);
      const mutations: [string, () => unknown[], Mutate][] = [
        [
          'item bytes and key',
          () => four().map(cloneItem),
          (b) => {
            const i = b[1] as KeySharesItem;
            i.payload.sharesData = donors[0].payload.sharesData;
            i.payload.publicKey = donors[0].payload.publicKey;
            i.data.publicKey = donors[0].payload.publicKey;
          },
        ],
        [
          'item IDs in place',
          () => four().map(cloneItem),
          (b) => {
            (b[0] as KeySharesItem).payload.operatorIds.reverse();
            (b[2] as KeySharesItem).payload.operatorIds[0] = 999;
          },
        ],
        [
          'item metadata',
          () => four().map(cloneItem),
          (b) => {
            const i = b[0] as KeySharesItem;
            i.data.ownerAddress = OTHER;
            i.data.chainId = 1;
          },
        ],
        [
          'array replace and push',
          () => four().map(cloneItem),
          (b) => {
            b[2] = donors[1];
            b.push(donors[2]);
          },
        ],
        [
          'array truncate',
          () => four().map(cloneItem),
          (b) => {
            b.length = 1;
          },
        ],
        [
          'payload bytes, key and registration',
          () =>
            generated.map((p) => ({
              ...p,
              operatorIds: [...p.operatorIds],
              registration: { ...p.registration },
            })),
          (b) => {
            const p = b[0] as Payload;
            p.sharesData = bareOf(donors[0]).sharesData;
            p.publicKey = bareOf(donors[0]).publicKey;
            p.registration!.ownerNonce = 1;
            p.operatorIds.splice(0, 1, 1);
          },
        ],
        [
          'bare bytes',
          () => four().map(bareOf),
          (b) => {
            (b[1] as Payload).sharesData = bareOf(donors[0]).sharesData;
            (b[1] as Payload).operatorIds.reverse();
          },
        ],
      ];
      for (const [name, make, mutate] of mutations) {
        for (const when of ['lookup', 'synchronous'] as const) {
          const batch = make();
          // Independent expectation captured before the call.
          const expected = batch.map((e) => ({
            ...fields(e as KeySharesItem),
          }));
          const h = harness({
            onLookup: () => {
              if (when === 'lookup') mutate(batch);
            },
          });
          const pending = callRoute(h, route, batch);
          if (when === 'synchronous') mutate(batch);
          const outcome = await pending.then(
            (value) => ({ ok: true as const, value }),
            (error: unknown) => ({ ok: false as const, error }),
          );
          if (outcome.ok) {
            await expectDelivered(h, route, outcome.value, expected, IDS4());
          } else {
            // Rejecting a detected mutation is allowed only before dispatch.
            expect(h.sends(), name).toEqual([]);
            expect(h.encodeSingle).not.toHaveBeenCalled();
            expect(h.encodeBulk).not.toHaveBeenCalled();
          }
        }
      }
    });
  }
});

// ---------------------------------------------------------------------------
// Seeded sweep (its name carries the layout, limit and routing filter terms;
// it also runs with the whole file)
// ---------------------------------------------------------------------------

describe('registration seeded sweep', () => {
  it('layout limit routing seeded sweep seed 0x53535650: routes, sizes, sources, positions and faults', async () => {
    const rand = prng(SEED);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
    const FAULTS = [
      'none',
      'legacy-item',
      'legacy-bare',
      'unknown-length',
      'ids-mismatch',
      'wrong-owner',
      'wrong-domain',
      'proof-swap',
      'partial-metadata',
      'over-cap',
    ] as const;
    type Fault = (typeof FAULTS)[number];
    const SOURCES = ['item', 'payload', 'bare'] as const;
    const POSITIONS = ['first', 'middle', 'last'] as const;
    const seen = new Map<string, number>();
    const mark = (key: string) => seen.set(key, (seen.get(key) ?? 0) + 1);

    for (const route of ROUTES) {
      for (const n of SIZES) {
        for (const fault of FAULTS) {
          const source = pick(SOURCES);
          const position = pick(POSITIONS);
          const count =
            fault === 'over-cap' ? CAPS[n] + 1 : 1 + Math.floor(rand() * 4);
          const start = Math.floor(rand() * (pools[n].length - count + 1));
          const members = pools[n].slice(start, start + count);
          const asSource = (item: KeySharesItem): unknown =>
            source === 'item'
              ? item
              : source === 'payload'
                ? payloadOf(item)
                : bareOf(item);
          const batch = members.map(asSource);
          const at =
            position === 'first'
              ? 0
              : position === 'last'
                ? batch.length - 1
                : Math.floor(batch.length / 2);
          const ids = idsFor(n);
          let matcher: RegExp | (new (...a: never[]) => Error) | undefined;
          // Metadata-only faults need a metadata-bearing target.
          const target = members[at];
          const metaTarget =
            source === 'bare' ? payloadOf(target) : asSource(target);
          switch (fault as Fault) {
            case 'none':
              break;
            case 'legacy-item':
              batch[at] = legacyItemFor(n, `sweep-${route}-${n}`);
              matcher = /legacy[\s\S]*1\.1\.0/i;
              break;
            case 'legacy-bare':
              batch[at] = legacyBareFor(n, `sweep-${route}-${n}`);
              matcher = /legacy[\s\S]*1\.1\.0/i;
              break;
            case 'unknown-length': {
              const b = bareOf(target);
              batch[at] = {
                ...b,
                sharesData: `${b.sharesData}${'00'.repeat(1 + Math.floor(rand() * 95))}`,
              };
              matcher = /fit neither the legacy nor the PoP layout/;
              break;
            }
            case 'ids-mismatch': {
              const b = asSource(target) as Payload | KeySharesItem;
              const swapped = [...ids];
              [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
              if ('payload' in b) {
                const c = cloneItem(b);
                c.payload.operatorIds = swapped;
                batch[at] = c;
              } else {
                batch[at] = { ...b, operatorIds: swapped };
              }
              matcher = /operator IDs/;
              break;
            }
            case 'wrong-owner':
              batch[at] =
                source === 'item' ? otherOwner[n] : payloadOf(otherOwner[n]);
              matcher = /not the registering owner/;
              break;
            case 'wrong-domain':
              batch[at] =
                source === 'item' ? stageItems[n] : payloadOf(stageItems[n]);
              matcher = /was signed for chain/;
              break;
            case 'proof-swap': {
              const donor = pools[n][(start + count) % pools[n].length];
              const i = Math.floor(rand() * n);
              if (source === 'item') {
                const c = cloneItem(target);
                c.payload.sharesData = swapProof(
                  c.payload.sharesData,
                  donor.payload.sharesData,
                  n,
                  i,
                );
                batch[at] = c;
              } else {
                const p = metaTarget as Payload;
                batch[at] = {
                  ...p,
                  sharesData: swapProof(
                    p.sharesData,
                    donor.payload.sharesData,
                    n,
                    i,
                  ),
                };
              }
              matcher = SharePoPVerificationError;
              break;
            }
            case 'partial-metadata': {
              if (source === 'item') {
                const c = cloneItem(target);
                delete (c.data as unknown as Record<string, unknown>)[
                  pick(['chainId', 'contractAddress'])
                ];
                batch[at] = c;
              } else {
                const p = { ...(metaTarget as Payload) };
                const reg = { ...p.registration } as Record<string, unknown>;
                delete reg[
                  pick([
                    'ownerAddress',
                    'ownerNonce',
                    'chainId',
                    'contractAddress',
                  ])
                ];
                batch[at] = { ...p, registration: reg };
              }
              matcher = ShareMetadataError;
              break;
            }
            case 'over-cap':
              matcher = new RegExp(
                `You can't register more than ${CAPS[n]} validators`,
              );
              break;
          }
          mark(`cell ${route} ${n} ${fault}`);
          mark(`source ${source}`);
          mark(`position ${position}`);
          const label = `${route} n=${n} ${fault} ${source} ${position} count=${batch.length}`;
          const h = harness({ size: n });
          if (!matcher) {
            const result = await callRoute(h, route, batch);
            const entries = batch.map((e) => fields(e as KeySharesItem));
            await expectDelivered(h, route, result, entries, ids);
            // Order and PoP byte lengths, independently of the encoder.
            for (const e of entries) {
              expect(hexToBytes(e.sharesData as Hex).length, label).toBe(
                popLength(n),
              );
            }
            mark(`delivered ${route} ${n}`);
          } else {
            await expectRejected(h, callRoute(h, route, batch), matcher).catch(
              (e) => {
                throw new Error(`${label}: ${String(e)}`);
              },
            );
            mark(`rejected ${route} ${n}`);
          }
        }
      }
    }

    // Coverage of every declared cell, source and position.
    for (const route of ROUTES) {
      for (const n of SIZES) {
        for (const fault of FAULTS) {
          expect(
            seen.get(`cell ${route} ${n} ${fault}`),
            `${route} ${n} ${fault}`,
          ).toBe(1);
        }
        expect(seen.get(`delivered ${route} ${n}`)).toBe(1);
        expect(seen.get(`rejected ${route} ${n}`)).toBe(FAULTS.length - 1);
      }
    }
    for (const s of SOURCES)
      expect(seen.get(`source ${s}`), s).toBeGreaterThan(0);
    for (const p of POSITIONS)
      expect(seen.get(`position ${p}`), p).toBeGreaterThan(0);
    expect([...seen.keys()].filter((k) => k.startsWith('cell')).length).toBe(
      ROUTES.length * SIZES.length * FAULTS.length,
    );
  }, 240_000);
});

// ---------------------------------------------------------------------------
// A metadata claim on `item.payload.registration` makes an item
// metadata-bearing. It is fully verified or rejected before any lookup,
// encoding or dispatch; it never falls back to bare.
// ---------------------------------------------------------------------------

describe('registration item payload envelope', () => {
  /** A fresh item with only `payload` set (empty `data`), as a caller can build it. */
  const payloadItem = (
    source: KeySharesItem,
    registration?: Record<string, unknown> | undefined,
    withRegistration = true,
  ): KeySharesItem => {
    const item = new KeySharesItem();
    item.payload.update(bareOf(source));
    if (withRegistration) {
      (item.payload as unknown as Record<string, unknown>).registration =
        registration;
    }
    return item;
  };
  const regOf = (item: KeySharesItem) => ({ ...payloadOf(item).registration });

  for (const route of ROUTES) {
    it(`layout: ${route}: an item whose payload.registration is invalid, incomplete or present-undefined is refused with no effects`, async () => {
      const [x, y] = four();
      const invalid: unknown[] = [
        // Inverted probe: synthetic PoP-length bytes, invalid contract.
        (() => {
          const item = new KeySharesItem();
          item.payload.publicKey = `0x${'11'.repeat(48)}`;
          item.payload.operatorIds = [...IDS4()];
          item.payload.sharesData = `0x${'00'.repeat(popLength(4))}`;
          item.payload.registration = {
            ownerAddress: WALLET,
            ownerNonce: 0,
            chainId: 560048,
            contractAddress: 'invalid address',
          };
          return item;
        })(),
        payloadItem(y, { ...regOf(y), contractAddress: 'invalid address' }),
        payloadItem(y, undefined),
        payloadItem(
          y,
          Object.fromEntries(
            Object.entries(regOf(y)).filter(([k]) => k !== 'chainId'),
          ),
        ),
        payloadItem(y, { ...regOf(y), ownerNonce: '101' }),
        // Plain-object item shape with the same claim.
        {
          data: {},
          payload: {
            ...bareOf(y),
            registration: { ...regOf(y), contractAddress: 'invalid address' },
          },
          error: null,
        },
      ];
      for (const entry of invalid) {
        for (const batch of [[entry], [x, entry]]) {
          const h = harness();
          await expectRejected(
            h,
            callRoute(h, route, batch),
            ShareMetadataError,
          );
        }
      }
      // data.publicKey / data.operators must agree with the claimed payload.
      const keyDiffers = payloadItem(y, regOf(y));
      keyDiffers.data.publicKey = x.payload.publicKey;
      const opsDiffer = payloadItem(y, regOf(y));
      (opsDiffer.data as unknown as Record<string, unknown>).operators = [
        ...operatorsFor(4).slice(1),
        { id: 999, operatorKey: operatorsFor(4)[0].operatorKey },
      ];
      for (const entry of [keyDiffers, opsDiffer]) {
        const h = harness();
        await expectRejected(
          h,
          callRoute(h, route, [x, entry]),
          ShareMetadataError,
        );
      }
      const ok = harness();
      await expectDelivered(
        ok,
        route,
        await callRoute(ok, route, [x, y]),
        [x, y].map(fields),
        IDS4(),
      );
    });

    it(`layout: ${route}: a valid payload.registration on an item is bound to the owner and domain and fully verified`, async () => {
      const [x, y] = four();
      // Wrong owner, wrong domain, corrupt proof: refused with no effects.
      const controls: [unknown[], RegExp | (new (...a: never[]) => Error)][] = [
        [
          [payloadItem(otherOwner[4], regOf(otherOwner[4]))],
          /not the registering owner/,
        ],
        [
          [x, payloadItem(stageItems[4], regOf(stageItems[4]))],
          /was signed for chain/,
        ],
        [
          [
            x,
            (() => {
              const item = payloadItem(y, regOf(y));
              item.payload.sharesData = swapProof(
                item.payload.sharesData,
                x.payload.sharesData,
                4,
                1,
              );
              return item;
            })(),
          ],
          SharePoPVerificationError,
        ],
        [
          [payloadItem(y, { ...regOf(y), ownerNonce: 7 })],
          SharePoPVerificationError,
        ],
      ];
      for (const [batch, matcher] of controls) {
        const h = harness();
        await expectRejected(h, callRoute(h, route, batch), matcher);
      }
      // A matching claim and a valid proof: delivered exactly.
      const claimed = [payloadItem(x, regOf(x)), payloadItem(y, regOf(y))];
      const h = harness();
      await expectDelivered(
        h,
        route,
        await callRoute(h, route, claimed),
        [x, y].map(fields),
        IDS4(),
      );
      // Raw route with an explicit Safe owner and a Safe claim.
      if (route === 'raw') {
        const safe = harness();
        await expectDelivered(
          safe,
          'raw',
          await callRoute(
            safe,
            'raw',
            [payloadItem(safeItems[0], regOf(safeItems[0]))],
            SAFE,
          ),
          [fields(safeItems[0])],
          IDS4(),
          SAFE,
        );
      }
    });

    it(`layout: ${route}: a data envelope and a payload.registration must be identical`, async () => {
      const [x, y] = four();
      const both = (source: KeySharesItem, reg: Record<string, unknown>) => {
        const item = cloneItem(source);
        (item.payload as unknown as Record<string, unknown>).registration = reg;
        return item;
      };
      const differing = [
        both(y, { ...regOf(y), ownerNonce: (y.data.ownerNonce as number) + 1 }),
        both(y, regOf(x)),
        both(y, { ...regOf(y), contractAddress: STAGE }),
        both(y, { ...regOf(y), ownerAddress: OTHER }),
        both(y, { ...regOf(y), contractAddress: 'invalid address' }),
        both(y, undefined as unknown as Record<string, unknown>),
      ];
      for (const entry of differing) {
        const h = harness();
        await expectRejected(
          h,
          callRoute(h, route, [x, entry]),
          ShareMetadataError,
        );
      }
      // Identical envelopes (addresses compared after EIP-55): delivered.
      const lower = regOf(y);
      lower.ownerAddress = (lower.ownerAddress as string).toLowerCase();
      lower.contractAddress = (lower.contractAddress as string).toLowerCase();
      const identical = [both(x, regOf(x)), both(y, lower)];
      const h = harness();
      await expectDelivered(
        h,
        route,
        await callRoute(h, route, identical),
        [x, y].map(fields),
        IDS4(),
      );
    });

    it(`layout: ${route}: a genuinely bare item (no claim anywhere) is still delivered`, async () => {
      const [x, y] = four();
      const bareItems = [x, y].map((s) => payloadItem(s, undefined, false));
      const plain = { data: {}, payload: bareOf(four()[2]), error: null };
      const h = harness();
      await expectDelivered(
        h,
        route,
        await callRoute(h, route, [...bareItems, plain]),
        [x, y, four()[2]].map(fields),
        IDS4(),
      );
    });
  }
});
