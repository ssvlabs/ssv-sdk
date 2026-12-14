/**
 * Checks: public PoP-only generation and network selection.
 *
 * Oracle: the node's `networkconfig/{mainnet,hoodi,hoodi-stage}.go` for the
 * network table, the PoP message encoding and signing rules for the payload,
 * and RSA/BLS computations done here outside the SDK.
 *
 * Test names start with `network` (network selection) or another word, so that
 * `-t 'network'` selects the network tests. The network oracle test reads the
 * node files from `SSV_POP_NODE_NETWORKCONFIG` (a directory) and checks their
 * SHA-256 before extracting values; without it that test is skipped.
 *
 * Every SDK module that loads the BLS library is imported dynamically, after a
 * gate is installed on `bls.init`, so that the cold checks observe a real
 * uninitialized library. Expectations are computed independently: slots at
 * fixed offsets, RSA decryption with fixture private keys through node-forge,
 * Lagrange recovery and signature checks through bls-eth-wasm, and the
 * preimage from its field-by-field encoding.
 */
import {
  createCipheriv,
  createHash,
  generateKeyPairSync,
  pbkdf2Sync,
  randomBytes,
} from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import bls from 'bls-eth-wasm';
import type { SecretKeyType } from 'bls-eth-wasm';
import * as forge from 'node-forge';
import {
  bytesToHex,
  createPublicClient,
  custom,
  getAddress,
  hexToBytes,
  keccak256,
  toBytes,
  type Chain,
  type Hex,
  type PublicClient,
} from 'viem';
import { mainnet } from 'viem/chains';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ConfigReturnType } from '@/config/create';
import {
  privateKeys as FIXTURE_RSA_PRIVATE,
  publicKeys as FIXTURE_RSA_PUBLIC,
} from '@/libs/ssv-keys/Encryption/__test__/RsaKeys';
// Type-only imports: erased at runtime; the modules are loaded dynamically.
import type * as KeysModule from '@/libs/ssv-keys';
import type * as SharePopModule from '@/libs/ssv-keys/share-pop';
import type * as NetworksModule from '@/libs/ssv-keys/share-pop/networks';
import type * as MetadataModule from '@/libs/ssv-keys/share-pop/metadata';
import type * as SdkModule from '@/sdk';
import type * as KeyStoreModule from '@/libs/ssv-keys/EthereumKeyStore/EthereumKeyStore';
import legacyItemJson from './mock-key-shares/item-with-operators.json';

// ---------------------------------------------------------------------------
// Cold-start gate: hold BLS initialization until the cold check releases it.
// ---------------------------------------------------------------------------

type BlsInit = (curve?: number) => Promise<void>;
const blsObject = bls as unknown as {
  init: BlsInit;
  deserializeHexStrToSecretKey?: unknown;
};
const coldAtLoad = typeof blsObject.deserializeHexStrToSecretKey !== 'function';
const realInit = blsObject.init;
let initCalls = 0;
let releaseInit: () => void = () => undefined;
const initGate = new Promise<void>((r) => {
  releaseInit = r;
});
blsObject.init = async (curve?: number) => {
  initCalls += 1;
  await initGate;
  return realInit(curve);
};

const load = async <T>(loader: () => Promise<T>) => {
  try {
    return { module: await loader(), error: undefined as unknown };
  } catch (error) {
    return { module: undefined as T | undefined, error };
  }
};
// Loaded after the gate as well, in case a config module reaches the BLS module.
const { contracts, hoodi } = await import('@/config/chains');
const { createMockConfig } = await import('@/mock/config');
const keysLoad = await load<typeof KeysModule>(() => import('@/libs/ssv-keys'));
const popLoad = await load<typeof SharePopModule>(
  () => import('@/libs/ssv-keys/share-pop'),
);
const networksLoad = await load<typeof NetworksModule>(
  () => import('@/libs/ssv-keys/share-pop/networks'),
);
const metadataLoad = await load<typeof MetadataModule>(
  () => import('@/libs/ssv-keys/share-pop/metadata'),
);
const sdkLoad = await load<typeof SdkModule>(() => import('@/sdk'));
const keyStoreLoad = await load<typeof KeyStoreModule>(
  () => import('@/libs/ssv-keys/EthereumKeyStore/EthereumKeyStore'),
);
const need = <T>(loaded: { module: T | undefined; error: unknown }): T => {
  if (!loaded.module) throw loaded.error ?? new Error('module did not load');
  return loaded.module;
};
const keys = () => need(keysLoad);
const pop = () => need(popLoad);
const networks = () => need(networksLoad);
const metadata = () => need(metadataLoad);
const sdkModule = () => need(sdkLoad);

type CreateSharesArgs = Parameters<typeof KeysModule.createShares>[0];
type Item = InstanceType<typeof KeysModule.KeySharesItem>;
/** Calls the public `createShares`, failing (not throwing synchronously) when absent. */
const createShares = (args: unknown): Promise<Item> =>
  Promise.resolve().then(() => {
    const fn = (keys() as { createShares?: unknown }).createShares;
    if (typeof fn !== 'function') {
      throw new Error('createShares is not exported from ./keys');
    }
    return (fn as (a: unknown) => Promise<Item>)(args);
  });

interface Tracked<T> {
  settled: boolean;
  value?: T;
  error?: unknown;
  done: Promise<void>;
}
const track = <T>(promise: Promise<T>): Tracked<T> => {
  const tracked: Tracked<T> = { settled: false, done: Promise.resolve() };
  tracked.done = promise.then(
    (value) => {
      tracked.settled = true;
      tracked.value = value;
    },
    (error) => {
      tracked.settled = true;
      tracked.error = error;
    },
  );
  return tracked;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const blsReady = async (): Promise<void> => {
  releaseInit();
  const blsModule = await import('@/libs/ssv-keys/BLS');
  if ('ensureBls' in blsModule && typeof blsModule.ensureBls === 'function') {
    await blsModule.ensureBls();
    return;
  }
  for (
    let i = 0;
    i < 500 && typeof blsObject.deserializeHexStrToSecretKey !== 'function';
    i += 1
  ) {
    await sleep(10);
  }
};

afterAll(() => {
  releaseInit();
  blsObject.init = realInit;
});

// ---------------------------------------------------------------------------
// Independent helpers (not SDK code).
// ---------------------------------------------------------------------------

const SIG = 96;
const PK = 48;
const ENC = 256;
const STEPS = [
  'length',
  'encoding',
  'signature',
  'reconstruction',
  'proof',
] as const;
const popLength = (n: number) => SIG + (PK + ENC + SIG) * n;
const legacyLength = (n: number) => SIG + (PK + ENC) * n;
const REMOVED_SSVKEYS = [
  'createThreshold',
  'encryptShares',
  'buildShares',
  'getThreshold',
] as const;
const REMOVED_ITEM = ['buildPayload'] as const;

/** Node network configuration, transcribed; the oracle test re-extracts it. */
const NODE_NETWORKS = [
  {
    name: 'mainnet',
    chainId: 1,
    contractAddress: '0xDD9BC35aE942eF0cFa76930954a156B3fF30a4E1',
  },
  {
    name: 'hoodi',
    chainId: 560048,
    contractAddress: '0x80b1D93D1b27d0C2f6Bf11F8A29337537De575d2',
  },
  {
    name: 'hoodi-stage',
    chainId: 560048,
    contractAddress: '0xA1563c18f5d95E82c5BA0512416722EA8243Ae27',
  },
] as const;
const NODE_FILES = {
  mainnet: {
    file: 'mainnet.go',
    sha256: '8f26aa1fe299dbfb8fc6394d4f3cd36b98b7bd2ce355caa09f68b33f26122ebb',
  },
  hoodi: {
    file: 'hoodi.go',
    sha256: '0c9463c0f863942d671f0b87a95ed0ab0fd034bbbfcb5d48b2644b38758f0b15',
  },
  'hoodi-stage': {
    file: 'hoodi-stage.go',
    sha256: '641ca18c5c5c2f2f6a7216900f1481eb8c9434e881592707209db94770597125',
  },
} as const;
const DOMAIN = {
  hoodi: NODE_NETWORKS[1],
  stage: NODE_NETWORKS[2],
  mainnet: NODE_NETWORKS[0],
  devnet: {
    name: 'devnet',
    chainId: 3151908,
    contractAddress: '0xBFfF570853d97636b78ebf262af953308924D3D8',
  },
} as const;
const OWNER_A = '0xe25583099ba105d9ec0a67f5ae86d90e50036425';
const OWNER_B = '0x81592c3de184a3e2c0dcb5a261bc107bfa91f494';
const OWNER_C = '0x0000000000000000000000000000000000c0ffee';
const PASSWORD = 'cp2-keystore-password-7f3a9c';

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
const strip0x = (value: string) => value.replace(/^0x/i, '');

/** A valid BLS12-381 secret (below the group order) derived from a label, without BLS. */
const secretHex = (label: string): Hex => {
  const bytes = keccak(toBytes(`cp2/${label}`));
  bytes[0] = 0x1f;
  return bytesToHex(bytes);
};

interface Operator {
  id: number | bigint;
  operatorKey: string;
  privatePem: string;
}
const fixtureOperators = (ids: ReadonlyArray<number | bigint>): Operator[] =>
  ids.map((id, i) => ({
    id,
    operatorKey: FIXTURE_RSA_PUBLIC[i % FIXTURE_RSA_PUBLIC.length],
    privatePem: Buffer.from(
      FIXTURE_RSA_PRIVATE[i % FIXTURE_RSA_PRIVATE.length],
      'base64',
    ).toString(),
  }));
const generatedRsa = Array.from({ length: 13 }, () => {
  const pair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  return {
    operatorKey: Buffer.from(pair.publicKey).toString('base64'),
    privatePem: pair.privateKey,
  };
});
const generatedOperators = (ids: ReadonlyArray<number | bigint>): Operator[] =>
  ids.map((id, i) => ({ id, ...generatedRsa[i] }));
const publicOperators = (ops: Operator[]) =>
  ops.map(({ id, operatorKey }) => ({ id, operatorKey }));

/** EIP-2335 v4 keystore (PBKDF2-SHA256, AES-128-CTR, SHA-256 checksum). */
const makeKeystore = (secret: Hex, password: string): string => {
  const salt = randomBytes(32);
  const iv = randomBytes(16);
  const c = 16;
  const dk = pbkdf2Sync(Buffer.from(password), salt, c, 32, 'sha256');
  const cipher = createCipheriv('aes-128-ctr', dk.subarray(0, 16), iv);
  const message = Buffer.concat([
    cipher.update(Buffer.from(strip0x(secret), 'hex')),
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
          c,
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
    description: 'cp2 synthetic keystore',
    pubkey: '',
    path: 'm/12381/3600/0/0/0',
    uuid: '00000000-0000-4000-8000-000000000002',
    version: 4,
  });
};

const offlineClient = (chain: Chain) => {
  const requests: unknown[] = [];
  const client = createPublicClient({
    chain,
    transport: custom({
      request: async (request: unknown) => {
        requests.push(request);
        throw new Error('offline test: no RPC');
      },
    }),
  }) as unknown as PublicClient;
  // The test mock api (`createMockConfig` -> `createMockApi`, src/mock/api.ts)
  // starts `publicClient.watchEvent` when a config is built. Neutralize that
  // watcher so every recorded request comes from the SDK path under test.
  (client as unknown as { watchEvent: () => () => void }).watchEvent =
    () => () =>
      undefined;
  return { client, requests };
};
const instanceConfig = (
  chain: Chain,
  setter: string,
): { config: ConfigReturnType; requests: unknown[] } => {
  const { client, requests } = offlineClient(chain);
  const base = contracts[hoodi.id];
  const config = createMockConfig({
    addresses: { ...base, setter: setter as Hex },
    publicClient: client,
    chain,
  });
  return { config, requests };
};
const chainOf = (id: number, name = `chain-${id}`): Chain =>
  ({
    id,
    name,
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: ['http://127.0.0.1:1'] } },
  }) as Chain;
const sdkFor = (chain: Chain, setter: string) => {
  const { config, requests } = instanceConfig(chain, setter);
  return { sdk: new (sdkModule().SSVSDK)(config), requests };
};
type GenerateArgs = Parameters<
  InstanceType<typeof SdkModule.SSVSDK>['utils']['generateKeyShares']
>[0];
type Payload = Awaited<
  ReturnType<
    InstanceType<typeof SdkModule.SSVSDK>['utils']['generateKeyShares']
  >
>[number];

/** The PoP message preimage, field by field, big-endian. */
const referencePreimage = (
  domain: { chainId: number; contractAddress: string },
  ownerAddress: string,
  nonce16: number,
  validatorPublicKey: Uint8Array,
  sharePublicKey: Uint8Array,
  operatorId: bigint,
  encryptedKey: Uint8Array,
): Uint8Array =>
  concat(
    new TextEncoder().encode('SSV_SHARE_POP_V1'),
    u64be(BigInt(domain.chainId)),
    hexToBytes(domain.contractAddress as Hex),
    hexToBytes(ownerAddress as Hex),
    u16be(nonce16),
    validatorPublicKey,
    sharePublicKey,
    u64be(operatorId),
    keccak(encryptedKey),
  );

interface Slots {
  signature: Uint8Array;
  sharePublicKeys: Uint8Array[];
  encryptedKeys: Uint8Array[];
  proofs: Uint8Array[];
}
const slotsOf = (sharesData: string, n: number): Slots => {
  const bytes = hexToBytes(sharesData as Hex);
  expect(bytes.length).toBe(popLength(n));
  const at = (offset: number, width: number) =>
    bytes.slice(offset, offset + width);
  return {
    signature: at(0, SIG),
    sharePublicKeys: Array.from({ length: n }, (_, i) => at(SIG + PK * i, PK)),
    encryptedKeys: Array.from({ length: n }, (_, i) =>
      at(SIG + PK * n + ENC * i, ENC),
    ),
    proofs: Array.from({ length: n }, (_, i) =>
      at(SIG + (PK + ENC) * n + SIG * i, SIG),
    ),
  };
};
const blsId = (value: bigint) => {
  const id = new bls.Id();
  id.setStr(value.toString(10));
  return id;
};
const rsaDecrypt = (privatePem: string, ciphertext: Uint8Array): string =>
  forge.pki
    .privateKeyFromPem(privatePem)
    .decrypt(Buffer.from(ciphertext).toString('binary'), 'RSAES-PKCS1-V1_5');

interface Expected {
  validatorSecret: Hex;
  operators: Operator[];
  ownerAddress: string;
  nonce: number;
  domain: { chainId: number; contractAddress: string };
}
/**
 * Independent check of a returned payload: sorted operator order, PoP length,
 * per-slot RSA decryption with that operator's private key, share key / slot
 * key equality, exact-degree recovery of the validator secret at the exact
 * IDs, σ over `${EIP-55 owner}:${nonce mod 65,536}`, and every proof over the
 * reference preimage. Returns the decrypted share secrets (secret sentinels).
 */
const independentCheck = (
  payload: { sharesData: string; publicKey: string; operatorIds: number[] },
  e: Expected,
): string[] => {
  const sorted = [...e.operators].sort((a, b) =>
    BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0,
  );
  const ids = sorted.map((o) => BigInt(o.id));
  const n = ids.length;
  expect(payload.operatorIds.map((id) => BigInt(id))).toEqual(ids);
  expect(payload.operatorIds.every((id) => typeof id === 'number')).toBe(true);
  const validator = new bls.SecretKey();
  validator.deserializeHexStr(strip0x(e.validatorSecret));
  const validatorPk = validator.getPublicKey();
  expect(payload.publicKey).toBe(`0x${validatorPk.serializeToHexStr()}`);
  const slots = slotsOf(payload.sharesData, n);

  const shareSecretHex: string[] = [];
  const shareSecrets: SecretKeyType[] = [];
  slots.encryptedKeys.forEach((ciphertext, i) => {
    const plain = rsaDecrypt(sorted[i].privatePem, ciphertext);
    expect(plain).toMatch(/^0x[0-9a-f]{64}$/);
    const sk = new bls.SecretKey();
    sk.deserializeHexStr(strip0x(plain));
    expect(bytesToHex(sk.getPublicKey().serialize())).toBe(
      bytesToHex(slots.sharePublicKeys[i]),
    );
    shareSecretHex.push(strip0x(plain));
    shareSecrets.push(sk);
  });

  // Exact degree quorum - 1 at the exact IDs.
  const quorum = n - (n - 1) / 3;
  const recover = (subset: number[]) => {
    const r = new bls.SecretKey();
    r.recover(
      subset.map((i) => shareSecrets[i]),
      subset.map((i) => blsId(ids[i])),
    );
    return r;
  };
  const first = Array.from({ length: quorum }, (_, i) => i);
  const last = Array.from({ length: quorum }, (_, i) => n - 1 - i);
  expect(recover(first).isEqual(validator)).toBe(true);
  expect(recover(last).isEqual(validator)).toBe(true);
  expect(recover(first.slice(0, quorum - 1)).isEqual(validator)).toBe(false);

  const nonce16 = e.nonce % 65536;
  const owner = getAddress(e.ownerAddress);
  const sigma = new bls.Signature();
  sigma.deserialize(slots.signature);
  expect(
    validatorPk.verify(sigma, keccak(toBytes(`${owner}:${nonce16}`))),
  ).toBe(true);
  slots.proofs.forEach((proofBytes, i) => {
    const proof = new bls.Signature();
    proof.deserialize(proofBytes);
    const sharePk = new bls.PublicKey();
    sharePk.deserialize(slots.sharePublicKeys[i]);
    const message = keccak(
      referencePreimage(
        e.domain,
        owner,
        nonce16,
        validatorPk.serialize(),
        slots.sharePublicKeys[i],
        ids[i],
        slots.encryptedKeys[i],
      ),
    );
    expect(sharePk.verify(proof, message), `proof ${i}`).toBe(true);
  });
  return shareSecretHex;
};

const verifierContext = (
  payload: { publicKey: string; operatorIds: number[] },
  e: Pick<Expected, 'ownerAddress' | 'nonce' | 'domain'>,
) => ({
  chainId: BigInt(e.domain.chainId),
  contractAddress: e.domain.contractAddress,
  ownerAddress: e.ownerAddress,
  ownerNonce: e.nonce,
  validatorPublicKey: payload.publicKey,
  operatorIds: payload.operatorIds,
});

/** Every string reachable from a value: own keys (incl. non-enumerable), error fields, inspect output. */
const reachableText = (root: unknown): string => {
  const out: string[] = [];
  const seen = new Set<unknown>();
  const visit = (v: unknown, depth: number) => {
    if (depth > 12) return;
    if (typeof v === 'string') {
      out.push(v);
      return;
    }
    if (typeof v === 'number' || typeof v === 'bigint') {
      out.push(String(v));
      return;
    }
    if (v instanceof Uint8Array) {
      out.push(bytesToHex(v));
      return;
    }
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) {
      return;
    }
    if (seen.has(v)) return;
    seen.add(v);
    for (const key of Reflect.ownKeys(v)) {
      out.push(String(key));
      let child: unknown;
      try {
        child = (v as Record<PropertyKey, unknown>)[key];
      } catch {
        continue;
      }
      if (typeof child !== 'function') visit(child, depth + 1);
    }
  };
  visit(root, 0);
  try {
    out.push(inspect(root, { depth: 12, showHidden: true }));
  } catch {
    // inspect is best effort
  }
  try {
    out.push(
      JSON.stringify(root, (_, v) => (typeof v === 'bigint' ? String(v) : v)) ??
        '',
    );
  } catch {
    // circular
  }
  if (root instanceof Error) out.push(String(root));
  return out.join('\n').toLowerCase();
};
const expectNoSentinels = (
  value: unknown,
  sentinels: string[],
  what: string,
) => {
  const text = reachableText(value);
  for (const sentinel of sentinels) {
    const needle = strip0x(sentinel).toLowerCase();
    expect(needle.length).toBeGreaterThan(8);
    expect(text.includes(needle), `${what} exposes a sentinel`).toBe(false);
  }
};

const rejectionOf = async (pending: Promise<unknown>) =>
  pending.then(
    (value) => ({ value, error: undefined as unknown }),
    (error: unknown) => ({ value: undefined as unknown, error }),
  );
const expectRejects = async (
  pending: Promise<unknown>,
  message: RegExp,
): Promise<Error> => {
  const { value, error } = await rejectionOf(pending);
  expect(value, 'no result may be returned').toBeUndefined();
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message).toMatch(message);
  return error as Error;
};
const expectSSVKeysRejection = async (
  pending: Promise<unknown>,
  message: RegExp,
) => {
  const error = await expectRejects(pending, message);
  expect(error).toBeInstanceOf(keys().SSVKeysException);
  return error;
};

const createArgs = (
  overrides: Partial<Record<keyof CreateSharesArgs, unknown>> & {
    operators?: unknown;
  } = {},
  ops: Operator[] = fixtureOperators([4, 1, 3, 2]),
) => ({
  validatorSecretKey: secretHex('default'),
  operators: publicOperators(ops),
  ownerAddress: OWNER_A,
  nonce: 3,
  network: 'hoodi',
  ...overrides,
});

// ---------------------------------------------------------------------------
// Cold calls, started before BLS is ready.
// ---------------------------------------------------------------------------

const COLD = [
  {
    secret: secretHex('cold/0'),
    ops: fixtureOperators([2147483653, 7, 4294967301, 3]),
    ownerAddress: OWNER_A,
    nonce: 0,
    network: 'hoodi' as const,
    domain: DOMAIN.hoodi,
  },
  {
    secret: secretHex('cold/1'),
    ops: fixtureOperators([10, 20, 30, 40]),
    ownerAddress: OWNER_B,
    nonce: 65537,
    network: 'hoodi-stage' as const,
    domain: DOMAIN.stage,
  },
  {
    secret: secretHex('cold/2'),
    ops: fixtureOperators([40, 30, 20, 10]),
    ownerAddress: OWNER_C,
    nonce: 65535,
    network: 'hoodi' as const,
    domain: DOMAIN.hoodi,
  },
];
const COLD_GENERATE = {
  secrets: [secretHex('cold/k0'), secretHex('cold/k1')],
  ops: fixtureOperators([1099511627779, 5, 6, 7]),
  ownerAddress: OWNER_B,
  nonce: 65535,
};
const coldStartedWithoutBls =
  typeof blsObject.deserializeHexStrToSecretKey !== 'function';
const coldCreate = COLD.map((c) =>
  track(
    createShares({
      validatorSecretKey: c.secret,
      operators: publicOperators(c.ops),
      ownerAddress: c.ownerAddress,
      nonce: c.nonce,
      network: c.network,
    }),
  ),
);
const coldGenerate = track(
  Promise.resolve().then(() => {
    const { sdk } = sdkFor(hoodi, DOMAIN.hoodi.contractAddress);
    return sdk.utils.generateKeyShares({
      keystore: COLD_GENERATE.secrets.map((s) => makeKeystore(s, PASSWORD)),
      keystorePassword: PASSWORD,
      operatorKeys: COLD_GENERATE.ops.map((o) => o.operatorKey),
      operatorIds: COLD_GENERATE.ops.map((o) => Number(o.id)),
      ownerAddress: COLD_GENERATE.ownerAddress,
      nonce: COLD_GENERATE.nonce,
    });
  }),
);

// File-level beforeAll hooks run before every test, so the cold calls are
// observed here, before the gate is released, and asserted in the cold test.
let coldSettledBeforeReady: boolean[] | undefined;
beforeAll(async () => {
  await sleep(100);
  coldSettledBeforeReady = [...coldCreate, coldGenerate].map((t) => t.settled);
  await blsReady();
});

describe('create cold start', () => {
  it('create and generate wait for one shared BLS initialization and stay isolated', async () => {
    expect(coldAtLoad).toBe(true);
    expect(coldStartedWithoutBls).toBe(true);
    expect(coldSettledBeforeReady).toHaveLength(coldCreate.length + 1);
    for (const settled of coldSettledBeforeReady ?? []) {
      expect(settled, 'a cold call settled before BLS was ready').toBe(false);
    }
    await blsReady();
    await Promise.all([...coldCreate, coldGenerate].map((t) => t.done));
    expect(initCalls, 'BLS initialized more than once').toBe(1);

    const seen = new Set<string>();
    coldCreate.forEach((t, k) => {
      expect(t.error).toBeUndefined();
      const item = t.value as Item;
      expect(item).toBeInstanceOf(keys().KeySharesItem);
      expect(item.error).toBeUndefined();
      independentCheck(item.payload, {
        validatorSecret: COLD[k].secret,
        operators: COLD[k].ops,
        ownerAddress: COLD[k].ownerAddress,
        nonce: COLD[k].nonce,
        domain: COLD[k].domain,
      });
      for (const pk of slotsOf(item.payload.sharesData, 4).sharePublicKeys) {
        const h = bytesToHex(pk);
        expect(seen.has(h), 'a share key appears in two calls').toBe(false);
        seen.add(h);
      }
    });
    expect(coldGenerate.error).toBeUndefined();
    const payloads = coldGenerate.value as Payload[];
    expect(payloads).toHaveLength(2);
    payloads.forEach((p, i) =>
      independentCheck(p, {
        validatorSecret: COLD_GENERATE.secrets[i],
        operators: COLD_GENERATE.ops,
        ownerAddress: COLD_GENERATE.ownerAddress,
        nonce: COLD_GENERATE.nonce + i,
        domain: DOMAIN.hoodi,
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// createShares
// ---------------------------------------------------------------------------

describe('create shares', () => {
  it('returns a verified KeySharesItem with readable payload fields and the four recorded values', async () => {
    const ops = fixtureOperators([4294967301, 7, 2147483653, 3]);
    const secret = secretHex('item');
    const item = await createShares(
      createArgs({ validatorSecretKey: secret, nonce: 42 }, ops),
    );
    expect(item).toBeInstanceOf(keys().KeySharesItem);
    expect(item.error).toBeUndefined();
    expect(item.payload).toBeInstanceOf(
      (new (keys().KeySharesItem)().payload as object).constructor,
    );
    expect(typeof item.payload.sharesData).toBe('string');
    expect(item.payload.operatorIds).toEqual([3, 7, 2147483653, 4294967301]);
    independentCheck(item.payload, {
      validatorSecret: secret,
      operators: ops,
      ownerAddress: OWNER_A,
      nonce: 42,
      domain: DOMAIN.hoodi,
    });
    // Four recorded registration values in the item's existing data object.
    const data = item.data as unknown as Record<string, unknown>;
    expect(data.ownerAddress).toBe(getAddress(OWNER_A));
    expect(data.ownerNonce).toBe(42);
    expect(data.chainId).toBe(560048);
    expect(data.contractAddress).toBe(DOMAIN.hoodi.contractAddress);
    expect(typeof data.ownerNonce).toBe('number');
    expect(typeof data.chainId).toBe('number');
    expect(item.data.publicKey).toBe(item.payload.publicKey);
    expect(item.data.operatorIds).toEqual(item.payload.operatorIds);
    expect(
      (item.data.operators ?? []).map((o) => [o.id, o.operatorKey]),
    ).toEqual(
      [...ops]
        .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1))
        .map((o) => [Number(o.id), o.operatorKey]),
    );
    // The direct item carries no duplicate payload context.
    expect(
      (item.payload as unknown as Record<string, unknown>).registration,
    ).toBeUndefined();
    // The ordered PoP verifier accepts the actual bytes in all five stages.
    const verified = await pop().verifySharePoP(
      item.payload.sharesData,
      verifierContext(item.payload, {
        ownerAddress: OWNER_A,
        nonce: 42,
        domain: DOMAIN.hoodi,
      }),
    );
    expect(verified.steps).toEqual(STEPS);
  });

  it('sweeps all committee sizes and both domains with exact out-of-order IDs and wrapped nonces', async () => {
    const cases = [
      { n: 4, network: 'hoodi', domain: DOMAIN.hoodi, nonce: 0 },
      { n: 4, network: 'hoodi-stage', domain: DOMAIN.stage, nonce: 65537 },
      { n: 7, network: 'hoodi', domain: DOMAIN.hoodi, nonce: 65535 },
      { n: 7, network: 'hoodi-stage', domain: DOMAIN.stage, nonce: 1 },
      { n: 10, network: 'hoodi', domain: DOMAIN.hoodi, nonce: 65536 },
      { n: 10, network: 'hoodi-stage', domain: DOMAIN.stage, nonce: 9 },
      { n: 13, network: 'hoodi', domain: DOMAIN.hoodi, nonce: 131073 },
      { n: 13, network: 'hoodi-stage', domain: DOMAIN.stage, nonce: 0 },
    ] as const;
    let checked = 0;
    for (const c of cases) {
      // Descending input with one ID above 2^32 and one above 2^31.
      const ids: number[] = Array.from({ length: c.n }, (_, i) =>
        i === 0 ? 4294967301 + c.n : i === 1 ? 2147483653 : 1000 - i * 17,
      );
      const ops = generatedOperators(ids);
      const secret = secretHex(`sweep/${c.n}/${c.network}`);
      const item = await createShares(
        createArgs(
          { validatorSecretKey: secret, nonce: c.nonce, network: c.network },
          ops,
        ),
      );
      expect(hexToBytes(item.payload.sharesData as Hex).length).toBe(
        popLength(c.n),
      );
      expect(hexToBytes(item.payload.sharesData as Hex).length).not.toBe(
        legacyLength(c.n),
      );
      independentCheck(item.payload, {
        validatorSecret: secret,
        operators: ops,
        ownerAddress: OWNER_A,
        nonce: c.nonce,
        domain: c.domain,
      });
      const data = item.data as unknown as Record<string, unknown>;
      expect([data.chainId, data.contractAddress, data.ownerNonce]).toEqual([
        c.domain.chainId,
        c.domain.contractAddress,
        c.nonce,
      ]);
      checked += 1;
    }
    expect(checked).toBe(cases.length);
  });

  it('keeps distinct owners, keys and calls apart, including overlapping calls with one key', async () => {
    const ops = fixtureOperators([11, 12, 13, 14]);
    const secret = secretHex('owners');
    const [a, b, again] = await Promise.all([
      createShares(
        createArgs({ validatorSecretKey: secret, ownerAddress: OWNER_A }, ops),
      ),
      createShares(
        createArgs({ validatorSecretKey: secret, ownerAddress: OWNER_B }, ops),
      ),
      createShares(
        createArgs({ validatorSecretKey: secret, ownerAddress: OWNER_A }, ops),
      ),
    ]);
    for (const [item, owner] of [
      [a, OWNER_A],
      [b, OWNER_B],
      [again, OWNER_A],
    ] as const) {
      independentCheck(item.payload, {
        validatorSecret: secret,
        operators: ops,
        ownerAddress: owner,
        nonce: 3,
        domain: DOMAIN.hoodi,
      });
    }
    // Each call splits afresh: no share key is reused across calls.
    const shareKeys = [a, b, again].map((item) =>
      slotsOf(item.payload.sharesData, 4).sharePublicKeys.map((k) =>
        bytesToHex(k),
      ),
    );
    const all = shareKeys.flat();
    expect(new Set(all).size).toBe(all.length);
    // A proof for owner B does not verify as owner A's.
    await expect(
      pop().verifySharePoP(
        b.payload.sharesData,
        verifierContext(b.payload, {
          ownerAddress: OWNER_A,
          nonce: 3,
          domain: DOMAIN.hoodi,
        }),
      ),
    ).rejects.toMatchObject({ failedStep: 'signature' });

    // Distinct keys in parallel: each result reconstructs its own key only.
    const secrets = [0, 1, 2, 3].map((k) => secretHex(`parallel/${k}`));
    const items = await Promise.all(
      secrets.map((s, k) =>
        createShares(
          createArgs(
            {
              validatorSecretKey: s,
              nonce: 100 + k,
              ownerAddress: [OWNER_A, OWNER_B, OWNER_C, OWNER_A][k],
              network: k % 2 ? 'hoodi-stage' : 'hoodi',
            },
            ops,
          ),
        ),
      ),
    );
    items.forEach((item, k) =>
      independentCheck(item.payload, {
        validatorSecret: secrets[k],
        operators: ops,
        ownerAddress: [OWNER_A, OWNER_B, OWNER_C, OWNER_A][k],
        nonce: 100 + k,
        domain: k % 2 ? DOMAIN.stage : DOMAIN.hoodi,
      }),
    );
    expect(new Set(items.map((i) => i.payload.publicKey)).size).toBe(4);
  });

  it('rejects one operator key used by two operators, in any encoding, and keys with more than one PEM block', async () => {
    const ids = [5, 17, 33, 900];
    const ops = generatedOperators(ids);
    const k = ops[0].operatorKey;
    const kPem = Buffer.from(k, 'base64').toString();
    const otherPem = Buffer.from(ops[3].operatorKey, 'base64').toString();
    const b64 = (text: string) => Buffer.from(text).toString('base64');
    const withKeys = (keys: string[]) => ({
      operators: ids.map((id, i) => ({ id, operatorKey: keys[i] })),
    });

    const duplicates: Array<[string, string[]]> = [
      ['same key four times', [k, k, k, k]],
      ['same key for a quorum', [k, k, k, ops[3].operatorKey]],
      ['same key in four encodings', [k, `${k}\n`, kPem, `  ${k}  `]],
      [
        'same key twice, out of ID order',
        [ops[1].operatorKey, ops[2].operatorKey, k, k],
      ],
    ];
    for (const [name, keys] of duplicates) {
      const error = (await expectSSVKeysRejection(
        createShares(createArgs(withKeys(keys), ops)),
        /operators \d+ and \d+ have the same operator key/,
      ).catch((e: unknown) => {
        throw new Error(`${name}: ${(e as Error).message}`);
      })) as { step?: string };
      expect(error.step, name).toBe('operators');
      expectNoSentinels(error, [secretHex('default')], name);
    }
    await expectSSVKeysRejection(
      createShares(createArgs(withKeys([k, k, k, ops[3].operatorKey]), ops)),
      /operators 5 and 17 /,
    );

    // The parser reads the first block only: a second block is refused
    // whether it repeats the key or carries another one.
    const twoBlocks: Array<[string, string]> = [
      ['second block repeats the key', b64(`${kPem}\n${kPem}`)],
      ['second block is another key', b64(`${kPem}\n${otherPem}`)],
      ['raw PEM with a second block', `${kPem}\n${otherPem}`],
    ];
    for (const [name, key] of twoBlocks) {
      const error = (await expectSSVKeysRejection(
        createShares(
          createArgs(
            withKeys([
              ops[1].operatorKey,
              key,
              ops[2].operatorKey,
              ops[3].operatorKey,
            ]),
            ops,
          ),
        ),
        /operator 17 key holds 2 PEM blocks/,
      ).catch((e: unknown) => {
        throw new Error(`${name}: ${(e as Error).message}`);
      })) as { step?: string; operatorId?: number };
      expect(error.step, name).toBe('operators');
      expect(error.operatorId, name).toBe(17);
    }

    // Distinct keys in mixed encodings stay accepted.
    const mixed = await createShares(
      createArgs(
        withKeys([
          k,
          `${ops[1].operatorKey}\n`,
          Buffer.from(ops[2].operatorKey, 'base64').toString(),
          `  ${ops[3].operatorKey}  `,
        ]),
        ops,
      ),
    );
    expect(mixed.payload.operatorIds).toEqual(ids);
  });

  it('validateSingleShares rejects bytes that fit neither layout, with or without the pop context', async () => {
    const ids = [5, 17, 33, 900];
    const ops = generatedOperators(ids);
    const created = await createShares(createArgs({}, ops));
    const full = created.payload.sharesData as string;
    expect(strip0x(full).length / 2).toBe(popLength(4));
    const signatureData = {
      ownerAddress: OWNER_A,
      ownerNonce: 3,
      publicKey: created.payload.publicKey as string,
    };
    const validate = (shares: string, pop?: unknown) =>
      new (keys().KeySharesItem)().validateSingleShares(shares, {
        ...signatureData,
        ...(pop === undefined ? {} : { pop }),
      } as never);
    const hoodi = { operatorIds: ids, network: 'hoodi' };
    const stage = { operatorIds: ids, network: 'hoodi-stage' };

    // The full payload: verified for its network, refused for the other.
    await validate(full, hoodi);
    const wrongNetwork = (await expectSSVKeysRejection(
      validate(full, stage),
      /proof step/,
    )) as { failedStep?: string };
    expect(wrongNetwork.failedStep).toBe('proof');

    const signatureOnly = full.slice(0, 2 + SIG * 2);
    const legacySized = full.slice(0, 2 + legacyLength(4) * 2);
    const neither: Array<[string, string, unknown]> = [
      ['last byte removed, other network', full.slice(0, -2), stage],
      ['last byte removed, own network', full.slice(0, -2), hoodi],
      ['last byte removed, no pop', full.slice(0, -2), undefined],
      ['one byte appended', `${full}00`, hoodi],
      ['signature only, other network', signatureOnly, stage],
      ['signature only, no pop', signatureOnly, undefined],
      ['signature only, no 0x', strip0x(signatureOnly), undefined],
      ['signature then non-hex', `${signatureOnly}zz`, undefined],
      ['odd number of hex digits', full.slice(0, -1), hoodi],
      [
        'legacy length for five operators',
        full.slice(0, 2 + legacyLength(5) * 2),
        undefined,
      ],
      ['empty', '0x', undefined],
    ];
    for (const [name, shares, pop] of neither) {
      const error = (await expectSSVKeysRejection(
        validate(shares, pop),
        /fit neither the legacy layout .* nor the PoP layout/,
      ).catch((e: unknown) => {
        throw new Error(`${name}: ${(e as Error).message}`);
      })) as { failedStep?: string };
      expect(error.failedStep, name).toBe('length');
    }

    // An exact legacy length keeps its signature check, and ignores pop.
    await validate(legacySized);
    await validate(legacySized, stage);
    await expectSSVKeysRejection(
      validate(legacySized, undefined).then(() =>
        new (keys().KeySharesItem)().validateSingleShares(legacySized, {
          ...signatureData,
          ownerNonce: 4,
        }),
      ),
      /./,
    );
  });

  it('rejects malformed inputs without a result: owner, nonce, operators, IDs, counts and key', async () => {
    const ops = fixtureOperators([1, 2, 3, 4]);
    const bad: Array<[string, Record<string, unknown>, RegExp]> = [
      ['owner not an address', { ownerAddress: '0x1234' }, /owner/i],
      ['owner missing', { ownerAddress: undefined }, /owner/i],
      ['nonce negative', { nonce: -1 }, /nonce/i],
      ['nonce fractional', { nonce: 1.5 }, /nonce/i],
      ['nonce unsafe', { nonce: 2 ** 53 }, /nonce/i],
      ['nonce as string', { nonce: '3' }, /nonce/i],
      ['nonce missing', { nonce: undefined }, /nonce/i],
      [
        'three operators',
        { operators: publicOperators(ops.slice(0, 3)) },
        /operator/i,
      ],
      [
        'five operators',
        { operators: publicOperators(fixtureOperators([1, 2, 3, 4, 5])) },
        /operator/i,
      ],
      [
        'duplicate ID',
        { operators: publicOperators(fixtureOperators([1, 2, 2, 4])) },
        /operator/i,
      ],
      [
        'zero ID',
        { operators: publicOperators(fixtureOperators([0, 2, 3, 4])) },
        /operator/i,
      ],
      [
        'negative ID',
        { operators: publicOperators(fixtureOperators([-1, 2, 3, 4])) },
        /operator/i,
      ],
      [
        'fractional ID',
        { operators: publicOperators(fixtureOperators([1.5, 2, 3, 4])) },
        /operator/i,
      ],
      [
        'unsafe ID',
        { operators: publicOperators(fixtureOperators([2 ** 53, 2, 3, 4])) },
        /operator/i,
      ],
      [
        'bigint ID beyond safe range',
        {
          operators: publicOperators(
            fixtureOperators([2n ** 53n + 1n, 2, 3, 4]),
          ),
        },
        /operator/i,
      ],
      [
        'missing operator key',
        { operators: [{ id: 1 }, ...publicOperators(ops.slice(1))] },
        /operator/i,
      ],
      [
        'invalid operator key',
        {
          operators: [
            { id: 1, operatorKey: 'bm90IGEga2V5' },
            ...publicOperators(ops.slice(1)),
          ],
        },
        /operator/i,
      ],
      ['operators not an array', { operators: 'x' }, /operator/i],
      [
        'key not 0x hex',
        { validatorSecretKey: strip0x(secretHex('k')) },
        /secret key/i,
      ],
      [
        'key too short',
        { validatorSecretKey: secretHex('k').slice(0, 64) },
        /secret key/i,
      ],
      ['key missing', { validatorSecretKey: undefined }, /secret key/i],
    ];
    for (const [name, override, message] of bad) {
      const error = await expectSSVKeysRejection(
        createShares(createArgs(override, ops)),
        message,
      ).catch((e: unknown) => {
        throw new Error(`${name}: ${(e as Error).message}`);
      });
      expectNoSentinels(error, [secretHex('default'), secretHex('k')], name);
    }
    // A 1024-bit operator key yields 128-byte ciphertexts: not a valid slot.
    const small = generateKeyPairSync('rsa', {
      modulusLength: 1024,
      publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    });
    const withSmall = [
      { id: 9, operatorKey: Buffer.from(small.publicKey).toString('base64') },
      ...publicOperators(ops.slice(1)),
    ];
    const error = await expectSSVKeysRejection(
      createShares(createArgs({ operators: withSmall }, ops)),
      /9/,
    );
    expectNoSentinels(error, [secretHex('default')], 'small RSA key');
  });

  it('verifies before returning: a broken signer yields a rejection, never a payload', async () => {
    const proto = bls.SecretKey.prototype as unknown as {
      sign: (m: string | Uint8Array) => unknown;
    };
    const realSign = proto.sign;
    proto.sign = function (this: SecretKeyType) {
      return realSign.call(this, keccak(toBytes('cp2/not-the-message')));
    };
    try {
      const { value, error } = await rejectionOf(createShares(createArgs()));
      expect(value).toBeUndefined();
      expect(error).toBeInstanceOf(pop().SharePoPVerificationError);
      expectNoSentinels(error, [secretHex('default')], 'verification failure');
    } finally {
      proto.sign = realSign;
    }
    // Restored signer works again.
    const item = await createShares(createArgs());
    expect(item.error).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// generateKeyShares through an SSVSDK instance
// ---------------------------------------------------------------------------

describe('generate key shares', () => {
  it('keeps its arguments and array shape, adds the four recorded values and uses nonce + i in input order', async () => {
    const ops = fixtureOperators([382, 378, 381, 379]);
    const secrets = [0, 1, 2].map((k) => secretHex(`generate/${k}`));
    const { sdk, requests } = sdkFor(hoodi, DOMAIN.hoodi.contractAddress);
    const args: GenerateArgs = {
      keystore: secrets.map((s) => makeKeystore(s, PASSWORD)),
      keystorePassword: PASSWORD,
      operatorKeys: ops.map((o) => o.operatorKey),
      operatorIds: ops.map((o) => Number(o.id)),
      ownerAddress: OWNER_C,
      nonce: 65534,
    };
    const payloads = await sdk.utils.generateKeyShares(args);
    expect(Array.isArray(payloads)).toBe(true);
    expect(payloads).toHaveLength(3);
    payloads.forEach((p, i) => {
      expect(p).toEqual(
        expect.objectContaining({
          sharesData: expect.any(String),
          publicKey: expect.any(String),
          operatorIds: [378, 379, 381, 382],
        }),
      );
      expect(typeof (p as { build?: unknown }).build).toBe('function');
      const registration = (p as unknown as { registration: unknown })
        .registration as Record<string, unknown>;
      expect(Object.keys(registration).sort()).toEqual([
        'chainId',
        'contractAddress',
        'ownerAddress',
        'ownerNonce',
      ]);
      expect(registration).toEqual({
        ownerAddress: getAddress(OWNER_C),
        ownerNonce: 65534 + i,
        chainId: 560048,
        contractAddress: DOMAIN.hoodi.contractAddress,
      });
      // nonce + i, wrapped at the signing boundary (65,534 / 65,535 / 0).
      independentCheck(p, {
        validatorSecret: secrets[i],
        operators: ops,
        ownerAddress: OWNER_C,
        nonce: 65534 + i,
        domain: DOMAIN.hoodi,
      });
    });
    // Array order follows the keystore order.
    expect(payloads.map((p) => p.publicKey)).toEqual(
      secrets.map((s) => {
        const sk = new bls.SecretKey();
        sk.deserializeHexStr(strip0x(s));
        return `0x${sk.getPublicKey().serializeToHexStr()}`;
      }),
    );
    // A single keystore string is accepted as before.
    const single = await sdk.utils.generateKeyShares({
      ...args,
      keystore: makeKeystore(secrets[0], PASSWORD),
      nonce: 5,
    });
    expect(single).toHaveLength(1);
    expect(
      (single[0] as unknown as { registration: { ownerNonce: number } })
        .registration.ownerNonce,
    ).toBe(5);
    expect(requests).toHaveLength(0);
  });

  it('takes the owner from its arguments, never from the wallet', async () => {
    const { config } = instanceConfig(hoodi, DOMAIN.hoodi.contractAddress);
    const withWallet = {
      ...config,
      walletClient: {
        account: { address: getAddress(OWNER_A) },
        chain: hoodi,
      },
    } as unknown as ConfigReturnType;
    const sdk = new (sdkModule().SSVSDK)(withWallet);
    const ops = fixtureOperators([1, 2, 3, 4]);
    const [payload] = await sdk.utils.generateKeyShares({
      keystore: makeKeystore(secretHex('owner'), PASSWORD),
      keystorePassword: PASSWORD,
      operatorKeys: ops.map((o) => o.operatorKey),
      operatorIds: ops.map((o) => Number(o.id)),
      ownerAddress: OWNER_B,
      nonce: 1,
    });
    expect(
      (payload as unknown as { registration: { ownerAddress: string } })
        .registration.ownerAddress,
    ).toBe(getAddress(OWNER_B));
    independentCheck(payload, {
      validatorSecret: secretHex('owner'),
      operators: ops,
      ownerAddress: OWNER_B,
      nonce: 1,
      domain: DOMAIN.hoodi,
    });
  });

  it('isolates overlapping generations on one instance', async () => {
    const { sdk } = sdkFor(hoodi, DOMAIN.stage.contractAddress);
    const ops = fixtureOperators([21, 22, 23, 24]);
    const calls = [0, 1, 2].map((k) => ({
      secret: secretHex(`overlap/${k}`),
      owner: [OWNER_A, OWNER_B, OWNER_C][k],
      nonce: 10 * k,
    }));
    const results = await Promise.all(
      calls.map((c) =>
        sdk.utils.generateKeyShares({
          keystore: [makeKeystore(c.secret, PASSWORD)],
          keystorePassword: PASSWORD,
          operatorKeys: ops.map((o) => o.operatorKey),
          operatorIds: ops.map((o) => Number(o.id)),
          ownerAddress: c.owner,
          nonce: c.nonce,
        }),
      ),
    );
    results.forEach(([payload], k) => {
      expect(
        (payload as unknown as { registration: Record<string, unknown> })
          .registration,
      ).toEqual({
        ownerAddress: getAddress(calls[k].owner),
        ownerNonce: calls[k].nonce,
        chainId: 560048,
        contractAddress: DOMAIN.stage.contractAddress,
      });
      independentCheck(payload, {
        validatorSecret: calls[k].secret,
        operators: ops,
        ownerAddress: calls[k].owner,
        nonce: calls[k].nonce,
        domain: DOMAIN.stage,
      });
    });
  });

  it('returns no partial array when a later keystore, an operator key or an argument fails', async () => {
    const { sdk } = sdkFor(hoodi, DOMAIN.hoodi.contractAddress);
    const ops = fixtureOperators([1, 2, 3, 4]);
    const base: GenerateArgs = {
      keystore: [
        makeKeystore(secretHex('partial/0'), PASSWORD),
        makeKeystore(secretHex('partial/1'), `${PASSWORD}-other`),
        makeKeystore(secretHex('partial/2'), PASSWORD),
      ],
      keystorePassword: PASSWORD,
      operatorKeys: ops.map((o) => o.operatorKey),
      operatorIds: ops.map((o) => Number(o.id)),
      ownerAddress: OWNER_A,
      nonce: 1,
    };
    const sentinels = [
      PASSWORD,
      secretHex('partial/0'),
      secretHex('partial/1'),
      secretHex('partial/2'),
    ];
    const cases: Array<[string, GenerateArgs]> = [
      ['second keystore password', base],
      [
        'operator key',
        {
          ...base,
          keystore: [base.keystore[0]],
          operatorKeys: ['bm90IGEga2V5', ...base.operatorKeys.slice(1)],
        },
      ],
      [
        'key/ID count mismatch',
        { ...base, keystore: [base.keystore[0]], operatorIds: [1, 2, 3] },
      ],
      [
        'unsafe nonce',
        { ...base, keystore: [base.keystore[0]], nonce: 2 ** 53 },
      ],
      [
        'unsafe nonce + i',
        {
          ...base,
          keystore: [base.keystore[0], base.keystore[2]],
          nonce: Number.MAX_SAFE_INTEGER,
        },
      ],
      ['malformed keystore', { ...base, keystore: ['{"version":4'] }],
    ];
    for (const [name, args] of cases) {
      const { value, error } = await rejectionOf(
        sdk.utils.generateKeyShares(args),
      );
      expect(value, name).toBeUndefined();
      expect(error, name).toBeInstanceOf(Error);
      expectNoSentinels(error, sentinels, name);
    }
  });
});

// ---------------------------------------------------------------------------
// Secrets, removed names and the reachable assembler
// ---------------------------------------------------------------------------

describe('secret containment', () => {
  it('outputs, errors, logs and prototypes of both return shapes carry no secret and no signer', async () => {
    const logged: unknown[] = [];
    const spies = (
      ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const
    ).map((m) =>
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
        logged.push(a);
      }),
    );
    try {
      const ops = fixtureOperators([31, 32, 33, 34]);
      const secret = secretHex('containment');
      const item = await createShares(
        createArgs({ validatorSecretKey: secret }, ops),
      );
      const shareSecrets = independentCheck(item.payload, {
        validatorSecret: secret,
        operators: ops,
        ownerAddress: OWNER_A,
        nonce: 3,
        domain: DOMAIN.hoodi,
      });
      const { sdk } = sdkFor(hoodi, DOMAIN.hoodi.contractAddress);
      const generateSecret = secretHex('containment/generate');
      const [payload] = await sdk.utils.generateKeyShares({
        keystore: makeKeystore(generateSecret, PASSWORD),
        keystorePassword: PASSWORD,
        operatorKeys: ops.map((o) => o.operatorKey),
        operatorIds: ops.map((o) => Number(o.id)),
        ownerAddress: OWNER_A,
        nonce: 3,
      });
      const generateShares = independentCheck(payload, {
        validatorSecret: generateSecret,
        operators: ops,
        ownerAddress: OWNER_A,
        nonce: 3,
        domain: DOMAIN.hoodi,
      });
      const sentinels = [
        secret,
        generateSecret,
        PASSWORD,
        ...shareSecrets,
        ...generateShares,
      ];
      expectNoSentinels(item, sentinels, 'createShares item');
      expectNoSentinels(item.toJson(), sentinels, 'item.toJson');
      expectNoSentinels(payload, sentinels, 'generateKeyShares payload');
      expectNoSentinels(logged, sentinels, 'console output');

      // Errors on the wrong-network and bad-key paths.
      for (const pending of [
        createShares(
          createArgs({ validatorSecretKey: secret, network: 'mainnet' }, ops),
        ),
        createShares(createArgs({ validatorSecretKey: strip0x(secret) }, ops)),
        createShares(createArgs({ validatorSecretKey: `${secret}00` }, ops)),
        sdkFor(
          mainnet,
          DOMAIN.mainnet.contractAddress,
        ).sdk.utils.generateKeyShares({
          keystore: makeKeystore(generateSecret, PASSWORD),
          keystorePassword: PASSWORD,
          operatorKeys: ops.map((o) => o.operatorKey),
          operatorIds: ops.map((o) => Number(o.id)),
          ownerAddress: OWNER_A,
          nonce: 3,
        }),
        sdk.utils.generateKeyShares({
          keystore: makeKeystore(generateSecret, PASSWORD),
          keystorePassword: `${PASSWORD}-wrong`,
          operatorKeys: ops.map((o) => o.operatorKey),
          operatorIds: ops.map((o) => Number(o.id)),
          ownerAddress: OWNER_A,
          nonce: 3,
        }),
      ]) {
        const { value, error } = await rejectionOf(pending);
        expect(value).toBeUndefined();
        expect(error).toBeInstanceOf(Error);
        expectNoSentinels(error, [...sentinels, `${PASSWORD}-wrong`], 'error');
      }
      expectNoSentinels(logged, sentinels, 'console output after errors');

      // No signer or secret accessor anywhere on the returned objects' prototypes.
      const forbidden =
        /sign|threshold|encrypt|^buildpayload$|^buildshares$|secret|privatekey/i;
      for (const root of [
        item,
        item.data,
        item.payload,
        ...(item.data.operators ?? []),
        payload,
      ]) {
        let proto = Object.getPrototypeOf(root);
        while (proto && proto !== Object.prototype) {
          for (const name of Object.getOwnPropertyNames(proto)) {
            expect(name, `prototype member ${name}`).not.toMatch(forbidden);
          }
          proto = Object.getPrototypeOf(proto);
        }
        for (const name of Object.getOwnPropertyNames(root)) {
          const v = (root as unknown as Record<string, unknown>)[name];
          if (typeof v === 'function') expect(name).not.toMatch(forbidden);
        }
      }
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});

describe('removed legacy creation', () => {
  it('the five removed names are unavailable on classes, instances and entries', async () => {
    const { SSVKeys, KeySharesItem } = keys();
    const instance = new SSVKeys() as unknown as Record<string, unknown>;
    for (const name of REMOVED_SSVKEYS) {
      expect(name in instance, `SSVKeys.${name}`).toBe(false);
      expect(
        (SSVKeys.prototype as unknown as Record<string, unknown>)[name],
      ).toBeUndefined();
    }
    expect('threshold' in instance, 'stored threshold state').toBe(false);
    const item = new KeySharesItem() as unknown as Record<string, unknown>;
    for (const name of REMOVED_ITEM) {
      expect(name in item, `KeySharesItem.${name}`).toBe(false);
    }
    // ./keys exports exactly its previous symbols plus createShares.
    expect(Object.keys(keys()).sort()).toEqual(
      [
        'KeyShares',
        'KeySharesItem',
        'OperatorPublicKeyError',
        'OperatorsCountsMismatchError',
        'SSVKeys',
        'SSVKeysException',
        'createShares',
      ].sort(),
    );
    // The package root re-exports createShares and none of the private modules.
    const main = (await import('@/main')) as Record<string, unknown>;
    expect(typeof main.createShares).toBe('function');
    const privateNames = new Set([
      ...Object.keys(pop()),
      ...Object.keys(networks()),
      ...Object.keys(metadata()),
      'Threshold',
      'Encryption',
      'buildSignature',
      'privateToPublicKey',
      'ensureBls',
    ]);
    for (const name of Object.keys(main)) {
      expect(privateNames.has(name), `main exports ${name}`).toBe(false);
    }
    expect(typeof main.SSVKeys).toBe('function');
    expect(
      (main.SSVKeys as { prototype: Record<string, unknown> }).prototype
        .createThreshold,
    ).toBeUndefined();
  });

  it('no SDK source defines or calls a removed name (source inventory)', () => {
    const root = fileURLToPath(new URL('../../../../', import.meta.url));
    expect(existsSync(join(root, 'libs/ssv-keys/SSVKeys.ts'))).toBe(true);
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) {
          if (!/^(__tests__|__test__|mock)$/.test(entry)) walk(path);
        } else if (/\.ts$/.test(entry) && !/\.test\.ts$/.test(entry)) {
          files.push(path);
        }
      }
    };
    walk(root);
    expect(files.length).toBeGreaterThan(50);
    const hits: string[] = [];
    const pattern =
      /\b(createThreshold|encryptShares|buildShares|getThreshold|buildPayload)\s*\(/;
    for (const file of files) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (pattern.test(line)) hits.push(`${relative(root, file)}:${i + 1}`);
        });
    }
    expect(hits).toEqual([]);
  });
});

describe('reachable assembler', () => {
  it('payload.build on both return shapes makes only an unsigned body that no reader accepts', async () => {
    const ops = fixtureOperators([41, 42, 43, 44]);
    const secret = secretHex('assembler');
    const item = await createShares(
      createArgs({ validatorSecretKey: secret }, ops),
    );
    const { sdk } = sdkFor(hoodi, DOMAIN.hoodi.contractAddress);
    const [payload] = await sdk.utils.generateKeyShares({
      keystore: makeKeystore(secret, PASSWORD),
      keystorePassword: PASSWORD,
      operatorKeys: ops.map((o) => o.operatorKey),
      operatorIds: ops.map((o) => Number(o.id)),
      ownerAddress: OWNER_A,
      nonce: 3,
    });
    const { KeySharesItem } = keys();
    for (const source of [item.payload, payload]) {
      const Payload = (source as object).constructor as new () => typeof source;
      const parsed = new KeySharesItem().buildSharesFromBytes(
        source.sharesData,
        4,
      );
      const body = new Payload();
      // Extra signing material is ignored: the assembler has no signing input.
      body.build({
        publicKey: source.publicKey,
        operatorIds: source.operatorIds,
        encryptedShares: parsed.sharesPublicKeys.map((publicKey, i) => ({
          publicKey,
          privateKey: parsed.encryptedKeys[i],
          operatorPublicKey: '',
        })),
        privateKey: secret,
        ownerAddress: OWNER_A,
        ownerNonce: 3,
        network: 'hoodi',
      } as never);
      const bytes = hexToBytes(body.sharesData as Hex);
      expect(bytes.length).toBe((PK + ENC) * 4);
      expect(bytes.length).not.toBe(legacyLength(4));
      expect(bytes.length).not.toBe(popLength(4));
      expect(() =>
        new KeySharesItem().buildSharesFromBytes(body.sharesData, 4),
      ).toThrow();
      await expect(
        pop().verifySharePoP(
          body.sharesData,
          verifierContext(source, {
            ownerAddress: OWNER_A,
            nonce: 3,
            domain: DOMAIN.hoodi,
          }),
        ),
      ).rejects.toMatchObject({ failedStep: 'length' });
      const reread = await KeySharesItem.fromJson({
        data: {
          ownerAddress: OWNER_A,
          ownerNonce: 3,
          publicKey: source.publicKey,
          operators: publicOperators(ops).map((o) => ({
            ...o,
            id: Number(o.id),
          })),
        },
        payload: {
          publicKey: body.publicKey,
          operatorIds: body.operatorIds,
          sharesData: body.sharesData,
        },
      });
      expect(
        reread.error,
        'an assembled body is not a valid item',
      ).toBeDefined();
      expectNoSentinels(body, [secret], 'assembled body');
    }
  });
});

// ---------------------------------------------------------------------------
// Registration metadata schema and classification (shared by the file and
// registration code)
// ---------------------------------------------------------------------------

describe('metadata schema', () => {
  const valid = {
    ownerAddress: getAddress(OWNER_B),
    ownerNonce: 7,
    chainId: 560048,
    contractAddress: DOMAIN.stage.contractAddress,
  };

  it('names the four fields and reads both forms to one checked snapshot', async () => {
    expect([...metadata().SHARE_REGISTRATION_FIELDS]).toEqual([
      'ownerAddress',
      'ownerNonce',
      'chainId',
      'contractAddress',
    ]);
    const ops = fixtureOperators([51, 52, 53, 54]);
    const secret = secretHex('snapshot');
    const item = await createShares(
      createArgs(
        {
          validatorSecretKey: secret,
          ownerAddress: OWNER_B,
          nonce: 7,
          network: 'hoodi-stage',
        },
        ops,
      ),
    );
    const { sdk } = sdkFor(hoodi, DOMAIN.stage.contractAddress);
    const [payload] = await sdk.utils.generateKeyShares({
      keystore: makeKeystore(secret, PASSWORD),
      keystorePassword: PASSWORD,
      operatorKeys: ops.map((o) => o.operatorKey),
      operatorIds: ops.map((o) => Number(o.id)),
      ownerAddress: OWNER_B,
      nonce: 7,
    });
    expect(metadata().readItemMetadata(item)).toEqual(valid);
    expect(metadata().readPayloadMetadata(payload)).toEqual(valid);

    const fromItem = metadata().snapshotItem(item);
    const fromPayload = metadata().snapshotPayload(payload);
    for (const [snapshot, source] of [
      [fromItem, item.payload],
      [fromPayload, payload],
    ] as const) {
      expect(snapshot).toBeDefined();
      const s = snapshot!;
      expect(s.metadata).toEqual(valid);
      expect(s.sharesData).toBeInstanceOf(Uint8Array);
      expect(bytesToHex(s.sharesData)).toBe(source.sharesData.toLowerCase());
      expect(s.context).toEqual({
        chainId: 560048n,
        contractAddress: DOMAIN.stage.contractAddress,
        ownerAddress: getAddress(OWNER_B),
        ownerNonce: 7n,
        validatorPublicKey: source.publicKey.toLowerCase(),
        operatorIds: [51n, 52n, 53n, 54n],
      });
      const verified = await pop().verifySharePoP(s.sharesData, s.context);
      expect(verified.steps).toEqual(STEPS);
    }
    // The snapshot owns its bytes and IDs.
    const before = bytesToHex(fromPayload!.sharesData);
    payload.sharesData = `0x${'00'.repeat(popLength(4))}`;
    payload.operatorIds[0] = 99;
    (
      payload as unknown as { registration: { ownerNonce: number } }
    ).registration.ownerNonce = 8;
    expect(bytesToHex(fromPayload!.sharesData)).toBe(before);
    expect(fromPayload!.context.operatorIds[0]).toBe(51n);
    expect(fromPayload!.metadata.ownerNonce).toBe(7);
  });

  it('classifies an absent envelope as bare and a present invalid or incomplete one as an error', async () => {
    const {
      readItemMetadata,
      readPayloadMetadata,
      snapshotItem,
      snapshotPayload,
    } = metadata();
    // Bare: no envelope at all.
    const barePayload = {
      sharesData: `0x${'11'.repeat(popLength(4))}`,
      publicKey: `0x${'22'.repeat(PK)}`,
      operatorIds: [1, 2, 3, 4],
    };
    expect(readPayloadMetadata(barePayload)).toBeUndefined();
    expect(snapshotPayload(barePayload)).toBeUndefined();
    const legacyItem = await keys().KeySharesItem.fromJson(legacyItemJson);
    expect(readItemMetadata(legacyItem)).toBeUndefined();
    expect(snapshotItem(legacyItem)).toBeUndefined();

    // Present: complete and valid, with normalization of a lowercase address.
    expect(
      readPayloadMetadata({
        ...barePayload,
        registration: {
          ...valid,
          contractAddress: valid.contractAddress.toLowerCase(),
        },
      }),
    ).toEqual(valid);

    const broken: Array<[string, unknown]> = [
      ['null envelope', null],
      ['array envelope', []],
      ['string envelope', 'hoodi'],
      ...(
        ['ownerAddress', 'ownerNonce', 'chainId', 'contractAddress'] as const
      ).map((field): [string, unknown] => {
        const copy: Record<string, unknown> = { ...valid };
        delete copy[field];
        return [`missing ${field}`, copy];
      }),
      ['owner not an address', { ...valid, ownerAddress: '0x1234' }],
      [
        'owner bad checksum',
        { ...valid, ownerAddress: OWNER_B.replace('c', 'C') },
      ],
      ['contract not an address', { ...valid, contractAddress: 'stage' }],
      ['nonce string', { ...valid, ownerNonce: '7' }],
      ['nonce negative', { ...valid, ownerNonce: -1 }],
      ['nonce fractional', { ...valid, ownerNonce: 7.5 }],
      ['nonce unsafe', { ...valid, ownerNonce: 2 ** 53 }],
      ['nonce bigint', { ...valid, ownerNonce: 7n }],
      ['chain string', { ...valid, chainId: '560048' }],
      ['chain zero', { ...valid, chainId: 0 }],
      ['chain unsafe', { ...valid, chainId: 2 ** 53 }],
      ['chain bigint', { ...valid, chainId: 560048n }],
    ];
    for (const [name, registration] of broken) {
      expect(
        () => readPayloadMetadata({ ...barePayload, registration }),
        `payload ${name}`,
      ).toThrow();
      expect(
        () => snapshotPayload({ ...barePayload, registration }),
        `payload snapshot ${name}`,
      ).toThrow();
    }
    // Items: chainId or contractAddress present opens the envelope; all four are then required.
    const itemWith = (fields: Record<string, unknown>) => {
      const item = new (keys().KeySharesItem)();
      item.payload.update(barePayload);
      Object.assign(item.data, {
        publicKey: barePayload.publicKey,
        ownerAddress: valid.ownerAddress,
        ownerNonce: valid.ownerNonce,
        ...fields,
      });
      return item;
    };
    expect(
      readItemMetadata(
        itemWith({
          chainId: valid.chainId,
          contractAddress: valid.contractAddress,
        }),
      ),
    ).toEqual(valid);
    for (const [name, fields] of [
      ['chain only', { chainId: valid.chainId }],
      ['contract only', { contractAddress: valid.contractAddress }],
      [
        'chain string',
        { chainId: '560048', contractAddress: valid.contractAddress },
      ],
      [
        'owner missing',
        {
          ownerAddress: null,
          chainId: valid.chainId,
          contractAddress: valid.contractAddress,
        },
      ],
      [
        'nonce missing',
        {
          ownerNonce: null,
          chainId: valid.chainId,
          contractAddress: valid.contractAddress,
        },
      ],
    ] as const) {
      expect(
        () => readItemMetadata(itemWith(fields)),
        `item ${name}`,
      ).toThrow();
      expect(
        () => snapshotItem(itemWith(fields)),
        `item snapshot ${name}`,
      ).toThrow();
    }
  });
});

// ---------------------------------------------------------------------------
// Network selection
// ---------------------------------------------------------------------------

const oracleDir = process.env.SSV_POP_NODE_NETWORKCONFIG;

describe('network table', () => {
  it.skipIf(!oracleDir)(
    'network oracle: the table equals the node configuration files',
    () => {
      const extracted = Object.entries(NODE_FILES).map(([name, f]) => {
        const path = join(oracleDir as string, f.file);
        const text = readFileSync(path);
        expect(createHash('sha256').update(text).digest('hex'), path).toBe(
          f.sha256,
        );
        const source = text.toString('utf8');
        const field = (re: RegExp) => {
          const m = source.match(re);
          expect(m, `${f.file} ${re}`).not.toBeNull();
          return (m as RegExpMatchArray)[1];
        };
        return {
          name: field(/\bName:\s*"([^"]+)"/),
          chainId: Number(field(/\bChainID:\s*(\d+)/)),
          contractAddress: field(
            /\bRegistryContractAddr:\s*ethcommon\.HexToAddress\("(0x[0-9a-fA-F]{40})"\)/,
          ),
          key: name,
        };
      });
      for (const e of extracted) expect(e.name).toBe(e.key);
      const fromNode = extracted.map(({ name, chainId, contractAddress }) => ({
        name,
        chainId,
        contractAddress: getAddress(contractAddress),
      }));
      expect(fromNode).toEqual(NODE_NETWORKS.map((n) => ({ ...n })));
      expect(
        networks().SHARE_NETWORKS.map(({ name, chainId, contractAddress }) => ({
          name,
          chainId,
          contractAddress,
        })),
      ).toEqual(fromNode);
    },
  );

  it('network table: three frozen node entries, two allowed for creation, SDK config agrees', () => {
    const { SHARE_NETWORKS, SHARE_CREATION_NETWORKS } = networks();
    expect(
      SHARE_NETWORKS.map(({ name, chainId, contractAddress }) => ({
        name,
        chainId,
        contractAddress,
      })),
    ).toEqual(NODE_NETWORKS.map((n) => ({ ...n })));
    expect(Object.isFrozen(SHARE_NETWORKS)).toBe(true);
    SHARE_NETWORKS.forEach((n) => expect(Object.isFrozen(n)).toBe(true));
    expect([...SHARE_CREATION_NETWORKS].sort()).toEqual([
      'hoodi',
      'hoodi-stage',
    ]);
    // The SDK's default instance setters are the table's contracts.
    expect(getAddress(contracts[mainnet.id].setter)).toBe(
      DOMAIN.mainnet.contractAddress,
    );
    expect(getAddress(contracts[hoodi.id].setter)).toBe(
      DOMAIN.hoodi.contractAddress,
    );
    expect(hoodi.id).toBe(DOMAIN.hoodi.chainId);
    expect(mainnet.id).toBe(DOMAIN.mainnet.chainId);
  });
});

describe('network selection by name', () => {
  it('network hoodi and hoodi-stage both succeed, share a chain and do not verify for each other', async () => {
    const ops = fixtureOperators([61, 62, 63, 64]);
    const secret = secretHex('network/names');
    const results = await Promise.all(
      (['hoodi', 'hoodi-stage'] as const).map((network) =>
        createShares(createArgs({ validatorSecretKey: secret, network }, ops)),
      ),
    );
    const [h, s] = results;
    const expectations = [
      [h, DOMAIN.hoodi, DOMAIN.stage],
      [s, DOMAIN.stage, DOMAIN.hoodi],
    ] as const;
    for (const [item, own, other] of expectations) {
      const data = item.data as unknown as Record<string, unknown>;
      expect(data.chainId).toBe(own.chainId);
      expect(data.contractAddress).toBe(own.contractAddress);
      independentCheck(item.payload, {
        validatorSecret: secret,
        operators: ops,
        ownerAddress: OWNER_A,
        nonce: 3,
        domain: own,
      });
      // Same chain ID, other contract: the proofs fail; σ alone does not bind the domain.
      await expect(
        pop().verifySharePoP(
          item.payload.sharesData,
          verifierContext(item.payload, {
            ownerAddress: OWNER_A,
            nonce: 3,
            domain: other,
          }),
        ),
      ).rejects.toMatchObject({ failedStep: 'proof' });
    }
  });

  it('network mainnet is refused naming 1.1.1, before the key is read', async () => {
    const error = await expectSSVKeysRejection(
      createShares(createArgs({ network: 'mainnet' })),
      /1\.1\.1/,
    );
    expect(error.message).toMatch(/mainnet/);
    // Network first: an invalid key does not change the error.
    const first = await expectSSVKeysRejection(
      createShares(
        createArgs({ network: 'mainnet', validatorSecretKey: 'not-a-key' }),
      ),
      /1\.1\.1/,
    );
    expect(first.message).not.toMatch(/secret key/i);
  });

  it('network names outside the table, missing names and free domains produce nothing', async () => {
    const cases: unknown[] = [
      'devnet',
      'holesky',
      'hoodi-dev',
      'stage',
      'Hoodi',
      'hoodi ',
      'HOODI-STAGE',
      '',
      undefined,
      null,
      560048,
      1,
      { chainId: 560048, contractAddress: DOMAIN.hoodi.contractAddress },
      { name: 'hoodi' },
      ['hoodi'],
    ];
    for (const network of cases) {
      const error = await expectSSVKeysRejection(
        createShares(createArgs({ network, validatorSecretKey: 'not-a-key' })),
        /network/i,
      );
      expect(error.message, String(network)).not.toMatch(/secret key/i);
    }
    const missing = createArgs() as Record<string, unknown>;
    delete missing.network;
    await expectSSVKeysRejection(createShares(missing), /network/i);
    // Free domain values next to an allowed name never reach a proof.
    const ops = fixtureOperators([71, 72, 73, 74]);
    const secret = secretHex('network/free');
    const { value } = await rejectionOf(
      createShares({
        ...createArgs({ validatorSecretKey: secret }, ops),
        chainId: DOMAIN.devnet.chainId,
        contractAddress: DOMAIN.devnet.contractAddress,
      }),
    );
    if (value !== undefined) {
      const item = value as Item;
      const data = item.data as unknown as Record<string, unknown>;
      expect([data.chainId, data.contractAddress]).toEqual([
        DOMAIN.hoodi.chainId,
        DOMAIN.hoodi.contractAddress,
      ]);
      independentCheck(item.payload, {
        validatorSecret: secret,
        operators: ops,
        ownerAddress: OWNER_A,
        nonce: 3,
        domain: DOMAIN.hoodi,
      });
    }
  });

  it('network resolver by name returns frozen entries and rejects everything else', () => {
    const { resolveShareNetworkByName } = networks();
    expect(resolveShareNetworkByName('hoodi')).toMatchObject(DOMAIN.hoodi);
    expect(resolveShareNetworkByName('hoodi-stage')).toMatchObject(
      DOMAIN.stage,
    );
    expect(() => resolveShareNetworkByName('mainnet')).toThrow(/1\.1\.1/);
    for (const bad of ['devnet', 'Hoodi', '', undefined, null, 560048]) {
      expect(() => resolveShareNetworkByName(bad)).toThrow();
    }
  });
});

describe('network selection by instance', () => {
  const ops = fixtureOperators([81, 82, 83, 84]);
  const generateArgs = (secret: Hex): GenerateArgs => ({
    keystore: makeKeystore(secret, PASSWORD),
    keystorePassword: PASSWORD,
    operatorKeys: ops.map((o) => o.operatorKey),
    operatorIds: ops.map((o) => Number(o.id)),
    ownerAddress: OWNER_A,
    nonce: 4,
  });

  it('network pair hoodi and stage select their entries, comparing the setter by byte value', async () => {
    const cases = [
      [hoodi, DOMAIN.hoodi.contractAddress, DOMAIN.hoodi, DOMAIN.stage],
      [hoodi, DOMAIN.stage.contractAddress, DOMAIN.stage, DOMAIN.hoodi],
      [
        hoodi,
        DOMAIN.stage.contractAddress.toLowerCase(),
        DOMAIN.stage,
        DOMAIN.hoodi,
      ],
      [
        chainOf(560048, 'Hoodi custom'),
        DOMAIN.hoodi.contractAddress,
        DOMAIN.hoodi,
        DOMAIN.stage,
      ],
    ] as const;
    for (const [chain, setter, expected, other] of cases) {
      const secret = secretHex(`network/instance/${setter}/${chain.name}`);
      const { sdk, requests } = sdkFor(chain, setter);
      const [payload] = await sdk.utils.generateKeyShares(generateArgs(secret));
      expect(
        (payload as unknown as { registration: Record<string, unknown> })
          .registration,
      ).toEqual({
        ownerAddress: getAddress(OWNER_A),
        ownerNonce: 4,
        chainId: expected.chainId,
        contractAddress: expected.contractAddress,
      });
      independentCheck(payload, {
        validatorSecret: secret,
        operators: ops,
        ownerAddress: OWNER_A,
        nonce: 4,
        domain: expected,
      });
      // A stage instance never yields a proof for the hoodi contract, and vice versa.
      await expect(
        pop().verifySharePoP(
          payload.sharesData,
          verifierContext(payload, {
            ownerAddress: OWNER_A,
            nonce: 4,
            domain: other,
          }),
        ),
      ).rejects.toMatchObject({ failedStep: 'proof' });
      expect(requests).toHaveLength(0);
    }
  });

  it('network pairs outside the table and mainnet fail before any keystore is decrypted', async () => {
    const KeyStore = need(keyStoreLoad).default;
    const spy = vi.spyOn(KeyStore.prototype, 'getPrivateKey');
    try {
      const cases: Array<[Chain, string, RegExp]> = [
        [mainnet, DOMAIN.mainnet.contractAddress, /1\.1\.1/],
        [mainnet, DOMAIN.hoodi.contractAddress, /network/i],
        [hoodi, DOMAIN.mainnet.contractAddress, /network/i],
        [hoodi, DOMAIN.devnet.contractAddress, /network/i],
        [hoodi, '0x0000000000000000000000000000000000000000', /network/i],
        [
          chainOf(DOMAIN.devnet.chainId),
          DOMAIN.devnet.contractAddress,
          /network/i,
        ],
        [chainOf(31337, 'Hardhat'), DOMAIN.hoodi.contractAddress, /network/i],
        [chainOf(1), DOMAIN.stage.contractAddress, /network/i],
      ];
      for (const [chain, setter, message] of cases) {
        const { sdk, requests } = sdkFor(chain, setter);
        const error = await expectRejects(
          sdk.utils.generateKeyShares(
            generateArgs(secretHex('network/refused')),
          ),
          message,
        );
        expect(error).toBeInstanceOf(keys().SSVKeysException);
        expect(requests).toHaveLength(0);
      }
      expect(
        spy,
        'a keystore was decrypted for a refused network',
      ).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('network resolver by instance matches only exact table pairs', () => {
    const { resolveShareNetworkByInstance } = networks();
    expect(
      resolveShareNetworkByInstance(
        560048,
        DOMAIN.stage.contractAddress.toLowerCase(),
      ),
    ).toMatchObject(DOMAIN.stage);
    expect(
      resolveShareNetworkByInstance(560048, DOMAIN.hoodi.contractAddress),
    ).toMatchObject(DOMAIN.hoodi);
    expect(() =>
      resolveShareNetworkByInstance(1, DOMAIN.mainnet.contractAddress),
    ).toThrow(/1\.1\.1/);
    for (const [chainId, setter] of [
      [560048, DOMAIN.mainnet.contractAddress],
      [1, DOMAIN.hoodi.contractAddress],
      [560049, DOMAIN.hoodi.contractAddress],
      ['560048', DOMAIN.hoodi.contractAddress],
      [560048, 'hoodi'],
      [560048, undefined],
      [undefined, DOMAIN.hoodi.contractAddress],
    ] as const) {
      expect(() => resolveShareNetworkByInstance(chainId, setter)).toThrow();
    }
  });

  it('network: a mainnet instance keeps working for calls other than generation', async () => {
    const { sdk } = sdkFor(mainnet, DOMAIN.mainnet.contractAddress);
    const shares = await sdk.utils
      .validateKeysharesJSON({
        account: getAddress(legacyItemJson.data.ownerAddress),
        operators: legacyItemJson.data.operators.map((o) => ({
          id: String(o.id),
          publicKey: o.operatorKey,
        })) as never,
        keyshares: { version: 'v1.1.0', shares: [legacyItemJson] } as never,
      })
      .then(
        (value) => ({ value, error: undefined as unknown }),
        (error: unknown) => ({ value: undefined, error }),
      );
    // Same outcome as the same call on a hoodi instance.
    const { sdk: hoodiSdk } = sdkFor(hoodi, DOMAIN.hoodi.contractAddress);
    const same = await hoodiSdk.utils
      .validateKeysharesJSON({
        account: getAddress(legacyItemJson.data.ownerAddress),
        operators: legacyItemJson.data.operators.map((o) => ({
          id: String(o.id),
          publicKey: o.operatorKey,
        })) as never,
        keyshares: { version: 'v1.1.0', shares: [legacyItemJson] } as never,
      })
      .then(
        (value) => ({ value, error: undefined as unknown }),
        (error: unknown) => ({ value: undefined, error }),
      );
    expect(String(shares.error)).toBe(String(same.error));
    expect(Array.isArray(shares.value)).toBe(Array.isArray(same.value));
    expect(typeof sdk.utils.getOperatorCapacity).toBe('function');
  });
});

// ---------------------------------------------------------------------------
// Metadata presence versus value. An own field that is present decides the
// classification, whatever its value; only an absent field is bare.
// ---------------------------------------------------------------------------

describe('metadata presence', () => {
  const owns = (value: object, key: string) =>
    Object.prototype.hasOwnProperty.call(value, key);
  const envelope = {
    ownerAddress: getAddress(OWNER_B),
    ownerNonce: 9,
    chainId: 560048,
    contractAddress: DOMAIN.hoodi.contractAddress,
  };
  const plainPayload = () => ({
    sharesData: `0x${'11'.repeat(popLength(4))}`,
    publicKey: `0x${'22'.repeat(PK)}`,
    operatorIds: [1, 2, 3, 4],
  });
  const plainItem = (fields: Record<string, unknown> = {}) => ({
    data: {
      ownerAddress: envelope.ownerAddress,
      ownerNonce: envelope.ownerNonce,
      publicKey: `0x${'22'.repeat(PK)}`,
      operators: [1, 2, 3, 4].map((id) => ({ id, operatorKey: 'k' })),
      ...fields,
    },
    payload: plainPayload(),
  });

  it('presence: a payload registration that is present but undefined fails closed', () => {
    const { readPayloadMetadata, snapshotPayload } = metadata();
    const present = { ...plainPayload(), registration: undefined };
    expect(owns(present, 'registration')).toBe(true);
    expect(() => readPayloadMetadata(present)).toThrow(keys().SSVKeysException);
    expect(() => snapshotPayload(present)).toThrow(keys().SSVKeysException);

    // An SDK payload with the field assigned undefined is the same case.
    const instance = new (keys().KeySharesItem)().payload;
    instance.update(plainPayload());
    (instance as unknown as { registration: unknown }).registration = undefined;
    expect(() => readPayloadMetadata(instance)).toThrow();
    expect(() => snapshotPayload(instance)).toThrow();

    // A registration that is only inherited is not an own field: it is not
    // bare, and it is not read as metadata either.
    const inherited = Object.assign(
      Object.create({ registration: { ...envelope } }) as object,
      plainPayload(),
    );
    expect(() => readPayloadMetadata(inherited)).toThrow();
    expect(() => snapshotPayload(inherited)).toThrow();
  });

  it('presence: an absent payload registration stays bare and a complete one normalizes', () => {
    const { readPayloadMetadata, snapshotPayload } = metadata();
    const absent = plainPayload();
    expect(owns(absent, 'registration')).toBe(false);
    expect(readPayloadMetadata(absent)).toBeUndefined();
    expect(snapshotPayload(absent)).toBeUndefined();
    const instance = new (keys().KeySharesItem)().payload;
    instance.update(plainPayload());
    expect(owns(instance, 'registration')).toBe(false);
    expect(readPayloadMetadata(instance)).toBeUndefined();
    expect(snapshotPayload(instance)).toBeUndefined();

    const complete = {
      ...plainPayload(),
      registration: {
        ...envelope,
        contractAddress: envelope.contractAddress.toLowerCase(),
      },
    };
    expect(readPayloadMetadata(complete)).toEqual(envelope);
    expect(snapshotPayload(complete)?.metadata).toEqual(envelope);
  });

  it('presence: item chainId or contractAddress present with no valid value fails closed', () => {
    const { readItemMetadata, snapshotItem } = metadata();
    for (const [name, fields] of [
      ['chainId undefined', { chainId: undefined }],
      ['contractAddress undefined', { contractAddress: undefined }],
      ['both undefined', { chainId: undefined, contractAddress: undefined }],
      ['both null', { chainId: null, contractAddress: null }],
      [
        'chainId undefined, contract set',
        { chainId: undefined, contractAddress: envelope.contractAddress },
      ],
    ] as const) {
      const item = plainItem(fields);
      expect(() => readItemMetadata(item), `item ${name}`).toThrow(
        keys().SSVKeysException,
      );
      expect(() => snapshotItem(item), `item snapshot ${name}`).toThrow(
        keys().SSVKeysException,
      );
    }
    // Inherited domain fields on the item data are not own fields.
    const inherited = plainItem() as { data: object; payload: object };
    inherited.data = Object.assign(
      Object.create({
        chainId: envelope.chainId,
        contractAddress: envelope.contractAddress,
      }) as object,
      inherited.data,
    );
    expect(() => readItemMetadata(inherited)).toThrow();
    expect(() => snapshotItem(inherited)).toThrow();
  });

  it('presence: an item without domain fields stays bare and a complete one normalizes', async () => {
    const { readItemMetadata, snapshotItem } = metadata();
    const absent = plainItem();
    expect(owns(absent.data, 'chainId')).toBe(false);
    expect(readItemMetadata(absent)).toBeUndefined();
    expect(snapshotItem(absent)).toBeUndefined();

    // SDK-owned legacy items carry no own domain fields, so they stay bare.
    const fresh = new (keys().KeySharesItem)();
    const legacy = await keys().KeySharesItem.fromJson(legacyItemJson);
    for (const item of [fresh, legacy]) {
      expect(owns(item.data, 'chainId')).toBe(false);
      expect(owns(item.data, 'contractAddress')).toBe(false);
      expect(readItemMetadata(item)).toBeUndefined();
      expect(snapshotItem(item)).toBeUndefined();
    }
    expect(Object.keys(JSON.parse(legacy.toJson()).data).sort()).toEqual(
      Object.keys(legacyItemJson.data).sort(),
    );

    const complete = plainItem({
      chainId: envelope.chainId,
      contractAddress: envelope.contractAddress.toLowerCase(),
    });
    expect(readItemMetadata(complete)).toEqual(envelope);
    expect(snapshotItem(complete)?.metadata).toEqual(envelope);
  });

  it('presence: item data update keeps a present domain field present', async () => {
    const { readItemMetadata } = metadata();
    // Present but undefined in the source object stays present on the item.
    const fromPresent = await keys().KeySharesItem.fromJson({
      data: { ...legacyItemJson.data, chainId: undefined },
      payload: legacyItemJson.payload,
    });
    expect(owns(fromPresent.data, 'chainId')).toBe(true);
    expect(() => readItemMetadata(fromPresent)).toThrow(
      keys().SSVKeysException,
    );
    const updated = new (keys().KeySharesItem)();
    updated.data.update({ ...legacyItemJson.data, contractAddress: undefined });
    expect(owns(updated.data, 'contractAddress')).toBe(true);
    expect(() => readItemMetadata(updated)).toThrow(keys().SSVKeysException);

    // Absent stays absent; complete values are copied.
    const fromAbsent = await keys().KeySharesItem.fromJson(legacyItemJson);
    expect(owns(fromAbsent.data, 'chainId')).toBe(false);
    expect(readItemMetadata(fromAbsent)).toBeUndefined();
    const fromComplete = await keys().KeySharesItem.fromJson({
      data: {
        ...legacyItemJson.data,
        ownerAddress: envelope.ownerAddress,
        ownerNonce: envelope.ownerNonce,
        chainId: envelope.chainId,
        contractAddress: envelope.contractAddress,
      },
      payload: legacyItemJson.payload,
    });
    expect(readItemMetadata(fromComplete)).toEqual(envelope);
  });

  it('presence: outputs of both creation APIs are unchanged', async () => {
    const {
      readItemMetadata,
      readPayloadMetadata,
      snapshotItem,
      snapshotPayload,
    } = metadata();
    const ops = fixtureOperators([61, 62, 63, 64]);
    const secret = secretHex('presence');
    const item = await createShares(
      createArgs(
        {
          validatorSecretKey: secret,
          ownerAddress: OWNER_B,
          nonce: 9,
          network: 'hoodi',
        },
        ops,
      ),
    );
    const { sdk } = sdkFor(hoodi, DOMAIN.hoodi.contractAddress);
    const [payload] = await sdk.utils.generateKeyShares({
      keystore: makeKeystore(secret, PASSWORD),
      keystorePassword: PASSWORD,
      operatorKeys: ops.map((o) => o.operatorKey),
      operatorIds: ops.map((o) => Number(o.id)),
      ownerAddress: OWNER_B,
      nonce: 9,
    });
    expect(owns(item.data, 'chainId')).toBe(true);
    expect(owns(item.data, 'contractAddress')).toBe(true);
    expect(owns(item.payload, 'registration')).toBe(false);
    expect(owns(payload, 'registration')).toBe(true);
    expect(readItemMetadata(item)).toEqual(envelope);
    expect(readPayloadMetadata(payload)).toEqual(envelope);
    expect(snapshotItem(item)?.metadata).toEqual(envelope);
    expect(snapshotPayload(payload)?.metadata).toEqual(envelope);
    expect(Object.keys(JSON.parse(item.toJson()).data).sort()).toEqual([
      'chainId',
      'contractAddress',
      'operators',
      'ownerAddress',
      'ownerNonce',
      'publicKey',
    ]);
    expect(Object.keys(JSON.parse(item.toJson()).payload).sort()).toEqual([
      'operatorIds',
      'publicKey',
      'sharesData',
    ]);
    expect(Object.keys(payload).sort()).toEqual([
      'operatorIds',
      'publicKey',
      'registration',
      'sharesData',
    ]);
    const reread = await keys().KeySharesItem.fromJson(item.toJson());
    expect(readItemMetadata(reread)).toEqual(envelope);
  });
});
