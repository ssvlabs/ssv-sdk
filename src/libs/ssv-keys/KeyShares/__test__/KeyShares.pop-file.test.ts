/**
 * Checks: PoP keyshares file round trip (also run with the pre-registration
 * tests).
 *
 * Oracles, all outside the SDK code under test:
 * - the keyshares file format: a PoP file is `v2.0.0`, every item's `data`
 *   records `chainId` and `contractAddress`, a `v2.0.0` item without either
 *   fails, `v1.1.0`/`v1.2.0` stay readable, no legacy file is written;
 * - the agreed registration metadata schema, the synchronous serializers
 *   (verified-snapshot serialization) and the async writer checks; a
 *   PoP-layout item with owner and nonce but no domain is incomplete;
 * - the PoP message encoding, field by field, and σ over
 *   `${EIP-55 owner}:${nonce mod 65,536}`, recomputed here with bls-eth-wasm
 *   and viem's Keccak on the bytes read back from disk;
 * - legacy reader and legacy item serialization outputs pinned by SHA-256 from
 *   the SDK before the PoP file changes.
 *
 * `createShares` records the verified snapshot of the item it returns, so a
 * fresh item serializes through both synchronous serializers; any mutation
 * after creation or after a reader's verification makes them throw. The async
 * writer verifies by itself.
 *
 * Seeded sweep: unsigned seed 0x53535650 drives committee size, network,
 * nonce, operator IDs, owner, validator key, source shape and mutation kind;
 * coverage of every declared cell is asserted.
 */
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bls from 'bls-eth-wasm';
import {
  bytesToHex,
  getAddress,
  hexToBytes,
  keccak256,
  toBytes,
  type Hex,
} from 'viem';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ConfigReturnType } from '@/config';
import { ensureBls } from '@/libs/ssv-keys/BLS';
import { SSVKeysException } from '@/libs/ssv-keys/exceptions/base';
import { createShares, KeyShares, KeySharesItem } from '@/libs/ssv-keys';
import { SharePoPVerificationError } from '@/libs/ssv-keys/share-pop';
import { ShareMetadataError } from '@/libs/ssv-keys/share-pop/metadata';
import { writeKeysharesFile } from '@/libs/utils/methods/write-keyshares-file';
import legacyItemJson from './mock-key-shares/item-with-operators.json';
import itemEmptyJson from './mock-key-shares/item-empty.json';
import itemMissedJson from './mock-key-shares/item-with-missed-operator-key.json';
import itemWrongJson from './mock-key-shares/item-with-wrong-operator-id.json';
import itemDupJson from './mock-key-shares/item-with-duplicated-operator-key.json';
import invalidStructJson from './mock-key-shares/multi-shares-invalid-struct.json';
import multiSharesJson from './mock-key-shares/multi-shares.json';
import oldSharesJson from './mock-key-shares/old-shares.json';
import validLegacyFile from '@/mock/keyshares/valid_keyshares.json';
import inconsistentFile from '@/mock/keyshares/inconsistent_operator_ids_keyshares.json';
import invalidKeyFile from '@/mock/keyshares/invalid_operator_key_keyshares.json';
import invalidDataFile from '@/mock/keyshares/invalid_shares_data_keyshares.json';

// ---------------------------------------------------------------------------
// Constants and independent helpers
// ---------------------------------------------------------------------------

const SEED = 0x53535650;
const SIG = 96;
const PK = 48;
const ENC = 256;
const popLength = (n: number) => SIG + (PK + ENC + SIG) * n;
const legacyLength = (n: number) => SIG + (PK + ENC) * n;

/** Node network configuration (the generation tests' oracle). */
const DOMAIN = {
  hoodi: {
    chainId: 560048,
    contractAddress: '0x58410Bef803ECd7E63B23664C586A6DB72DAf59c',
  },
  'hoodi-stage': {
    chainId: 560048,
    contractAddress: '0xc07B3E9671f884FDa67E1e7D43d952E0e1369fd8',
  },
} as const;
type NetworkName = keyof typeof DOMAIN;
const OWNER = getAddress('0xe25583099ba105d9ec0a67f5ae86d90e50036425');
const OTHER_OWNER = getAddress('0x81592c3de184a3e2c0dcb5a261bc107bfa91f494');

const sha256 = (data: string | Uint8Array) =>
  createHash('sha256').update(data).digest('hex');
const keccak = (data: Uint8Array): Uint8Array => keccak256(data, 'bytes');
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

/** A valid BLS12-381 secret (below the group order) derived from a label. */
const secretHex = (label: string): Hex => {
  const bytes = keccak(toBytes(`cp3/${label}`));
  bytes[0] = 0x1f;
  return bytesToHex(bytes);
};

// 13 distinct 2048-bit RSA operator keys (file readers reject duplicate keys).
const RSA = Array.from({ length: 13 }, () => {
  const pair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  return {
    operatorKey: Buffer.from(pair.publicKey).toString('base64'),
    pem: pair.publicKey,
  };
});
const operatorsFor = (ids: readonly number[]) =>
  ids.map((id, i) => ({ id, operatorKey: RSA[i].operatorKey }));

interface Made {
  item: KeySharesItem;
  secret: Hex;
  ids: number[];
  owner: string;
  nonce: number;
  network: NetworkName;
}
const make = async (opts: {
  label: string;
  ids?: number[];
  owner?: string;
  nonce?: number;
  network?: NetworkName;
}): Promise<Made> => {
  // Ascending, so operator i gets RSA key i in input, payload and file.
  const ids = [...(opts.ids ?? [11, 22, 33, 44])].sort((a, b) => a - b);
  const owner = getAddress(opts.owner ?? OWNER);
  const nonce = opts.nonce ?? 7;
  const network = opts.network ?? 'hoodi';
  const secret = secretHex(opts.label);
  const item = await createShares({
    validatorSecretKey: secret,
    operators: operatorsFor(ids),
    ownerAddress: owner,
    nonce,
    network,
  });
  return {
    item,
    secret,
    ids,
    owner,
    nonce,
    network,
  };
};

type FileItem = {
  data: {
    ownerNonce: number;
    ownerAddress: string;
    publicKey: string;
    operators: { id: number; operatorKey: string }[];
    chainId: number;
    contractAddress: string;
  };
  payload: { sharesData: string; publicKey: string; operatorIds: number[] };
};
/** The expected v2.0.0 item, built from the creation inputs (not the SDK serializer). */
const expectedFileItem = (m: Made): FileItem => ({
  data: {
    ownerNonce: m.nonce,
    ownerAddress: m.owner,
    publicKey: m.item.payload.publicKey,
    operators: m.ids.map((id) => ({
      id,
      operatorKey: RSA[m.ids.indexOf(id)].operatorKey,
    })),
    chainId: DOMAIN[m.network].chainId,
    contractAddress: DOMAIN[m.network].contractAddress,
  },
  payload: {
    sharesData: m.item.payload.sharesData,
    publicKey: m.item.payload.publicKey,
    operatorIds: [...m.ids],
  },
});
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const v2File = (items: FileItem[]) => ({
  version: 'v2.0.0',
  createdAt: '2026-12-03T00:00:00.000Z',
  shares: items,
});
const barePayload = (m: Made) => ({
  sharesData: m.item.payload.sharesData,
  publicKey: m.item.payload.publicKey,
  operatorIds: [...m.ids],
});
/** Generated-payload form with `registration` (as `sdk.utils.generateKeyShares` returns). */
const generatedPayload = (m: Made) => ({
  ...barePayload(m),
  registration: {
    ownerAddress: m.owner,
    ownerNonce: m.nonce,
    chainId: DOMAIN[m.network].chainId,
    contractAddress: DOMAIN[m.network].contractAddress,
  },
});

/** Flip one byte at an absolute offset of the shares data. */
const flipByte = (sharesData: string, offset: number): string => {
  const bytes = hexToBytes(sharesData as Hex);
  bytes[offset] ^= 0x01;
  return bytesToHex(bytes);
};

/**
 * Independent check of a file item read back from disk: PoP length, slot
 * offsets, σ over the wrapped nonce, and every proof over the reference
 * preimage for the recorded domain, owner, logical nonce and operator order.
 */
const independentVerify = (fileItem: FileItem) => {
  const { data, payload } = fileItem;
  const n = payload.operatorIds.length;
  const bytes = hexToBytes(payload.sharesData as Hex);
  expect(bytes.length).toBe(popLength(n));
  const at = (offset: number, width: number) =>
    bytes.slice(offset, offset + width);
  const validatorPk = new bls.PublicKey();
  validatorPk.deserialize(hexToBytes(payload.publicKey as Hex));
  const nonce16 = data.ownerNonce % 65536;
  const sigma = new bls.Signature();
  sigma.deserialize(at(0, SIG));
  expect(
    validatorPk.verify(
      sigma,
      keccak(toBytes(`${getAddress(data.ownerAddress)}:${nonce16}`)),
    ),
    'sigma',
  ).toBe(true);
  for (let i = 0; i < n; i += 1) {
    const sharePkBytes = at(SIG + PK * i, PK);
    const enc = at(SIG + PK * n + ENC * i, ENC);
    const proofBytes = at(SIG + (PK + ENC) * n + SIG * i, SIG);
    const preimage = concat(
      new TextEncoder().encode('SSV_SHARE_POP_V1'),
      u64be(BigInt(data.chainId)),
      hexToBytes(data.contractAddress as Hex),
      hexToBytes(getAddress(data.ownerAddress) as Hex),
      u16be(nonce16),
      hexToBytes(payload.publicKey as Hex),
      sharePkBytes,
      u64be(BigInt(payload.operatorIds[i])),
      keccak(enc),
    );
    expect(preimage.length).toBe(202);
    const sharePk = new bls.PublicKey();
    sharePk.deserialize(sharePkBytes);
    const proof = new bls.Signature();
    proof.deserialize(proofBytes);
    expect(sharePk.verify(proof, keccak(preimage)), `proof ${i}`).toBe(true);
  }
};

// ---------------------------------------------------------------------------
// Writer config and file-effect helpers
// ---------------------------------------------------------------------------

const configFor = (
  network: NetworkName | { chainId: number; contractAddress: string },
  operators: { id: number; operatorKey: string }[] = [],
) =>
  ({
    chain: {
      id:
        typeof network === 'string' ? DOMAIN[network].chainId : network.chainId,
    },
    contractAddresses: {
      setter:
        typeof network === 'string'
          ? DOMAIN[network].contractAddress
          : network.contractAddress,
    },
    api: {
      getOperators: vi.fn().mockResolvedValue({
        blockNumber: 1,
        operators: operators.map((o) => ({
          id: String(o.id),
          publicKey: Buffer.from(o.operatorKey, 'base64').toString('utf-8'),
          validatorCount: '0',
          isPrivate: false,
          whitelisted: [],
          whitelistedContract: '0x0000000000000000000000000000000000000000',
        })),
      }),
    },
  }) as unknown as ConfigReturnType;

const tempDirs: string[] = [];
const newDir = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ssv-sdk-cp3-'));
  tempDirs.push(dir);
  return dir;
};
const readFileJson = async (path: string) =>
  JSON.parse(await readFile(path, 'utf-8'));

/** Hash of the existing destination (or `absent`). */
const fileState = async (path: string) =>
  existsSync(path) ? sha256(await readFile(path)) : 'absent';

/** A writer call that must reject and leave the destination exactly as it was. */
const expectRejectedWrite = async (
  path: string,
  run: () => Promise<unknown>,
  message?: RegExp,
) => {
  const before = await fileState(path);
  const outcome = run();
  if (message) await expect(outcome).rejects.toThrow(message);
  else await expect(outcome).rejects.toThrow();
  expect(await fileState(path)).toBe(before);
  return before;
};

/** An existing destination file whose bytes must survive a rejected write. */
const seedExisting = async (dir: string) => {
  const path = join(dir, 'existing.json');
  await writeFile(path, '{"pre-existing":"cp3 sentinel"}\n', 'utf-8');
  return path;
};

type WriterExtra = {
  ownerAddress?: string;
  nonce?: number;
  operators?: { id: number; operatorKey: string }[];
};

const readItems = async (content: unknown) =>
  (await KeyShares.fromJson(content as object)).list();

// ---------------------------------------------------------------------------

let fixture: Made[] = [];

beforeAll(async () => {
  await ensureBls();
  fixture = [
    await make({ label: 'a', nonce: 7 }),
    await make({ label: 'b', nonce: 8 }),
    await make({ label: 'c', nonce: 9, network: 'hoodi-stage' }),
  ];
});

afterAll(async () => {
  await Promise.all(
    tempDirs.map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe('pop file reader', () => {
  it('reads a v2.0.0 file: every item fully verified with its recorded context', async () => {
    const file = v2File(fixture.map(expectedFileItem));
    for (const content of [file, JSON.stringify(file)]) {
      const items = await readItems(content);
      expect(items).toHaveLength(3);
      items.forEach((item, i) => {
        expect(item.error).toBeUndefined();
        expect(item.data.chainId).toBe(DOMAIN[fixture[i].network].chainId);
        expect(item.data.contractAddress).toBe(
          DOMAIN[fixture[i].network].contractAddress,
        );
        expect(item.data.ownerNonce).toBe(fixture[i].nonce);
        expect(item.payload.sharesData).toBe(
          fixture[i].item.payload.sharesData,
        );
      });
    }
  });

  it('rejects a v2.0.0 item that lacks chainId or contractAddress', async () => {
    for (const drop of ['chainId', 'contractAddress'] as const) {
      const broken = clone(expectedFileItem(fixture[0]));
      delete (broken.data as Partial<FileItem['data']>)[drop];
      const [item, neighbor] = await readItems(
        v2File([broken, expectedFileItem(fixture[1])]),
      );
      expect(item.error, drop).toBeInstanceOf(ShareMetadataError);
      expect(neighbor.error).toBeUndefined();
    }
  });

  it('rejects a PoP-layout item with owner and nonce but no domain, from both readers', async () => {
    const broken = clone(expectedFileItem(fixture[0]));
    delete (broken.data as Partial<FileItem['data']>).chainId;
    delete (broken.data as Partial<FileItem['data']>).contractAddress;
    const [fromFile] = await readItems(v2File([broken]));
    expect(fromFile.error).toBeInstanceOf(ShareMetadataError);
    const direct = await KeySharesItem.fromJson(broken);
    expect(direct.error).toBeInstanceOf(ShareMetadataError);
    // Never completed from defaults: the incomplete item is never verified.
    expect(() => direct.toJson()).toThrow(/verif/i);
  });

  it('validates version against layout: legacy item in v2.0.0, PoP item in v1.x', async () => {
    const legacyInV2 = await readItems({
      version: 'v2.0.0',
      createdAt: '2026-12-03T00:00:00.000Z',
      shares: [legacyItemJson],
    });
    expect(legacyInV2[0].error).toBeInstanceOf(SSVKeysException);
    expect(String(legacyInV2[0].error?.message)).toMatch(/layout/i);
    for (const version of ['v1.1.0', 'v1.2.0']) {
      const popInV1 = await readItems({
        version,
        createdAt: '2026-12-03T00:00:00.000Z',
        shares: [expectedFileItem(fixture[0])],
      });
      expect(popInV1[0].error, version).toBeInstanceOf(SSVKeysException);
      expect(String(popInV1[0].error?.message)).toMatch(/layout/i);
    }
    // Mixed v2.0.0 collection: the legacy entry fails, the PoP entry verifies.
    const mixed = await readItems({
      version: 'v2.0.0',
      createdAt: '2026-12-03T00:00:00.000Z',
      shares: [expectedFileItem(fixture[0]), legacyItemJson],
    });
    expect(mixed[0].error).toBeUndefined();
    expect(mixed[1].error).toBeInstanceOf(SSVKeysException);
  });

  it('rejects tampered bytes and wrong recorded context at the right stage', async () => {
    const base = expectedFileItem(fixture[0]);
    const n = base.payload.operatorIds.length;
    const proofOffset = SIG + (PK + ENC) * n;
    const encOffset = SIG + PK * n;
    const cases: Array<[string, (f: FileItem) => void, string | undefined]> = [
      [
        'proof byte',
        (f) => {
          f.payload.sharesData = flipByte(
            f.payload.sharesData,
            proofOffset + 5,
          );
        },
        undefined,
      ],
      [
        'ciphertext byte',
        (f) => {
          f.payload.sharesData = flipByte(f.payload.sharesData, encOffset + 17);
        },
        'proof',
      ],
      [
        'sigma byte',
        (f) => {
          f.payload.sharesData = flipByte(f.payload.sharesData, 40);
        },
        undefined,
      ],
      [
        'owner',
        (f) => {
          f.data.ownerAddress = OTHER_OWNER;
        },
        'signature',
      ],
      [
        'nonce',
        (f) => {
          f.data.ownerNonce += 1;
        },
        'signature',
      ],
      [
        'chainId',
        (f) => {
          f.data.chainId = 17000;
        },
        'proof',
      ],
      [
        'contract',
        (f) => {
          f.data.contractAddress = DOMAIN['hoodi-stage'].contractAddress;
        },
        'proof',
      ],
      [
        'truncated',
        (f) => {
          f.payload.sharesData = f.payload.sharesData.slice(0, -2);
        },
        undefined,
      ],
    ];
    for (const [name, mutate, step] of cases) {
      const f = clone(base);
      mutate(f);
      const [item] = await readItems(v2File([f]));
      expect(item.error, name).toBeInstanceOf(SSVKeysException);
      if (step) {
        expect(item.error, name).toBeInstanceOf(SharePoPVerificationError);
        expect((item.error as SharePoPVerificationError).failedStep, name).toBe(
          step,
        );
      }
    }
  });

  it('rejects wrong operator IDs and a wrong item public key', async () => {
    const base = expectedFileItem(fixture[0]);
    const wrongId = clone(base);
    wrongId.payload.operatorIds[3] = 45;
    wrongId.data.operators[3].id = 45;
    const otherKey = clone(base);
    otherKey.data.publicKey = fixture[1].item.payload.publicKey;
    const otherPayloadKey = clone(base);
    otherPayloadKey.data.publicKey = fixture[1].item.payload.publicKey;
    otherPayloadKey.payload.publicKey = fixture[1].item.payload.publicKey;
    for (const [name, f] of [
      ['operator id', wrongId],
      ['data publicKey', otherKey],
      ['both publicKeys', otherPayloadKey],
    ] as const) {
      const [item] = await readItems(v2File([f]));
      expect(item.error, name).toBeInstanceOf(SSVKeysException);
    }
  });

  it('accepts the three supported versions and rejects others', async () => {
    for (const version of ['v1.1.0', 'v1.2.0', 'v2.0.0']) {
      const empty = await KeyShares.fromJson({ ...v2File([]), version });
      expect(empty.list(), version).toEqual([]);
    }
    await expect(
      KeyShares.fromJson({ ...v2File([]), version: 'v2.1.0' }),
    ).rejects.toThrow(
      /does not have the same version.*as supported by ssv-keys/,
    );
    await expect(
      KeyShares.fromJson({ ...v2File([]), version: 'v1.3.0' }),
    ).rejects.toThrow(
      /does not have the same version.*as supported by ssv-keys/,
    );
  });

  it('keeps legacy readers equal to the earlier base (pinned)', async () => {
    const describeItem = (i: KeySharesItem) => ({
      json: i.toJson(),
      error: i.error
        ? `${(i.error as Error).constructor.name}: ${(i.error as Error).message}`
        : null,
    });
    const files: Array<[string, unknown, string]> = [
      [
        'old-shares',
        oldSharesJson,
        'abd2be26982277aa0d35fbb0adfe995714cb2aaf131ba005eb6c6affadaeb08a',
      ],
      [
        'multi-shares',
        multiSharesJson,
        '8b8cafac7f4f0c945a17b93724ad768dce3957143571f68571f29f8f3b89a0e0',
      ],
      [
        'invalid-struct',
        invalidStructJson,
        '19773eeacf795d9312e44fe670016e7da2d12f9381e899619174e9f1dd06050c',
      ],
      [
        'valid_keyshares',
        validLegacyFile,
        'ded5019bf2f2f9a6c639214e46a56d14eac7240eab5741d572db1cfd0c148ffb',
      ],
      [
        'inconsistent',
        inconsistentFile,
        '8ae44d6068754c16cd3d88570cbad04805c54fc08a647b561e7872e4b7456844',
      ],
      [
        'invalid-key',
        invalidKeyFile,
        'd9b8083318ad6f3654c9b816ad5e407a1e9bcdf333190009410423346b9421e5',
      ],
      [
        'invalid-data',
        invalidDataFile,
        'd9b8083318ad6f3654c9b816ad5e407a1e9bcdf333190009410423346b9421e5',
      ],
    ];
    for (const [name, content, pin] of files) {
      for (const form of [content, JSON.stringify(content)]) {
        const items = await readItems(form);
        expect(sha256(JSON.stringify(items.map(describeItem))), name).toBe(pin);
      }
    }
    const itemPins: Array<[string, unknown, string]> = [
      [
        'item-with-operators',
        legacyItemJson,
        'eb8dbb467c44632299741b2c791d1279287188d5eaf85572a2f1c775b9beb3cc',
      ],
      [
        'item-empty',
        itemEmptyJson,
        '57309e81a6a0abb22702f46e9f19295693b5e22b5711bc85d2bbaa7033ab4ad8',
      ],
      [
        'item-missed-key',
        itemMissedJson,
        'fe98f33a43211e0ea44788cca8ad8220d75dea0400a7e586e1ee06b1776a8615',
      ],
      [
        'item-wrong-id',
        itemWrongJson,
        'd078e245664ed676cb371e9947c1baa0ce138a64ecfb7dc86d4f46a45eb0dd7d',
      ],
      [
        'item-dup-key',
        itemDupJson,
        'e5db24af32ef0d55c91fc28206af52cb3d8ba1c896cf383bcf10272a39f8930b',
      ],
    ];
    for (const [name, content, pin] of itemPins) {
      const item = await KeySharesItem.fromJson(content);
      expect(sha256(JSON.stringify(describeItem(item))), name).toBe(pin);
    }
  });
});

describe('pop file synchronous serializers', () => {
  it('legacy unversioned item serialization is unchanged (pinned)', async () => {
    const legacy = await KeySharesItem.fromJson(legacyItemJson);
    expect(legacy.error).toBeUndefined();
    expect(sha256(legacy.toJson())).toBe(
      'cfb83f2fc8f6e13f0d4ccabe979369f4ee6890517f7b273f1e7010c70f2ef2f4',
    );
    expect(sha256(new KeySharesItem().toJson())).toBe(
      '4143f9b99cf434363e049bff85608a66f756b3d9892add56f8710dd374f11cf6',
    );
  });

  it('serializes a reader-verified PoP item and collection from explicit schema fields', async () => {
    const expected = fixture.map(expectedFileItem);
    const items = await readItems(v2File(expected));
    items.forEach((item, i) => {
      const parsed = JSON.parse(item.toJson());
      expect(parsed).toEqual(expected[i]);
      expect(Object.keys(parsed.payload).sort()).toEqual([
        'operatorIds',
        'publicKey',
        'sharesData',
      ]);
    });
    const collection = new KeyShares(items);
    const text = collection.toJson();
    expect(typeof text).toBe('string');
    const parsed = JSON.parse(text);
    expect(parsed.version).toBe('v2.0.0');
    expect(typeof parsed.createdAt).toBe('string');
    expect(parsed.shares).toEqual(expected);
    parsed.shares.forEach(independentVerify);
    // Round trip through the reader again.
    const again = await readItems(text);
    expect(again.map((i) => i.error)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(JSON.parse(new KeyShares(again).toJson()).shares).toEqual(expected);
  });

  it('a fresh createShares item serializes synchronously; mutated after creation it throws', async () => {
    const m = fixture[0];
    expect(JSON.parse(m.item.toJson())).toEqual(expectedFileItem(m));
    const fresh = JSON.parse(new KeyShares([m.item]).toJson());
    expect(fresh.version).toBe('v2.0.0');
    expect(fresh.shares).toEqual([expectedFileItem(m)]);
    independentVerify(fresh.shares[0]);
    const mutations: Array<[string, (i: KeySharesItem) => void]> = [
      [
        'sharesData',
        (i) => {
          i.payload.sharesData = flipByte(i.payload.sharesData, 300);
        },
      ],
      [
        'ownerNonce',
        (i) => {
          i.data.ownerNonce = (i.data.ownerNonce as number) + 1;
        },
      ],
      [
        'contractAddress',
        (i) => {
          i.data.contractAddress = DOMAIN['hoodi-stage'].contractAddress;
        },
      ],
    ];
    for (const [name, mutate] of mutations) {
      const created = await make({ label: `fresh-${name}` });
      expect(() => created.item.toJson(), name).not.toThrow();
      mutate(created.item);
      expect(() => created.item.toJson(), name).toThrow(/verif/i);
      expect(() => new KeyShares([created.item]).toJson(), name).toThrow(
        /verif/i,
      );
    }
    const reopened = await KeySharesItem.fromJson(m.item);
    expect(reopened.error).toBeUndefined();
    expect(JSON.parse(reopened.toJson())).toEqual(expectedFileItem(m));
    const fromString = await KeySharesItem.fromJson(
      JSON.stringify(expectedFileItem(m)),
    );
    expect(fromString.error).toBeUndefined();
    expect(JSON.parse(new KeyShares([fromString]).toJson()).shares).toEqual([
      expectedFileItem(m),
    ]);
  });

  it('rejects a verified item mutated after verification (mutated snapshot)', async () => {
    const mutations: Array<[string, (i: KeySharesItem) => void]> = [
      [
        'sharesData',
        (i) => {
          i.payload.sharesData = flipByte(i.payload.sharesData, 300);
        },
      ],
      [
        'ownerNonce',
        (i) => {
          i.data.ownerNonce = (i.data.ownerNonce as number) + 1;
        },
      ],
      [
        'ownerAddress',
        (i) => {
          i.data.ownerAddress = OTHER_OWNER;
        },
      ],
      [
        'chainId',
        (i) => {
          i.data.chainId = 1;
        },
      ],
      [
        'contractAddress',
        (i) => {
          i.data.contractAddress = DOMAIN['hoodi-stage'].contractAddress;
        },
      ],
      [
        'operatorIds',
        (i) => {
          i.payload.operatorIds = [...i.payload.operatorIds].reverse();
        },
      ],
      [
        'operatorKey',
        (i) => {
          (i.data.operators as { operatorKey: string }[])[0].operatorKey =
            RSA[12].operatorKey;
        },
      ],
      [
        'publicKey',
        (i) => {
          i.payload.publicKey = fixture[1].item.payload.publicKey;
        },
      ],
    ];
    for (const [name, mutate] of mutations) {
      const [item] = await readItems(v2File([expectedFileItem(fixture[0])]));
      expect(item.error).toBeUndefined();
      mutate(item);
      expect(() => item.toJson(), name).toThrow(/verif/i);
      expect(() => new KeyShares([item]).toJson(), name).toThrow(/verif/i);
    }
  });

  it('KeyShares.toJson rejects legacy, mixed, unknown and empty output', async () => {
    const legacy = await KeySharesItem.fromJson(legacyItemJson);
    const [pop] = await readItems(v2File([expectedFileItem(fixture[0])]));
    expect(() => new KeyShares([legacy]).toJson()).toThrow(/legacy/i);
    expect(() => new KeyShares([pop, legacy]).toJson()).toThrow(/legacy/i);
    expect(() => new KeyShares([legacy, pop]).toJson()).toThrow(/legacy/i);
    expect(() => new KeyShares([new KeySharesItem()]).toJson()).toThrow();
    expect(() => new KeyShares([pop, new KeySharesItem()]).toJson()).toThrow();
    expect(() => new KeyShares().toJson()).toThrow();
    const legacyFile = await KeyShares.fromJson(validLegacyFile);
    expect(() => legacyFile.toJson()).toThrow(/legacy/i);
  });
});

describe('pop file async writer', () => {
  it('writes and reopens every source shape as v2.0.0 with metadata on every item', async () => {
    const dir = await newDir();
    const [a, b, c] = fixture;
    const reopenedA = await KeySharesItem.fromJson(a.item);
    const sources: Array<[string, Made, unknown, WriterExtra]> = [
      ['createShares item (fresh)', a, a.item, {}],
      ['reader-verified item', a, reopenedA, {}],
      ['generated payload, no writer context', b, generatedPayload(b), {}],
      ['structured object', c, expectedFileItem(c), {}],
      [
        'bare payload with writer context',
        b,
        barePayload(b),
        {
          ownerAddress: b.owner,
          nonce: b.nonce,
          operators: operatorsFor(b.ids),
        },
      ],
    ];
    for (const [name, m, share, extra] of sources) {
      const path = join(dir, `${sha256(name).slice(0, 8)}.json`);
      const config = configFor(m.network, operatorsFor(m.ids));
      await writeKeysharesFile(config, {
        path,
        shares: [share as never],
        ...extra,
      });
      const content = await readFileJson(path);
      expect(content.version, name).toBe('v2.0.0');
      expect(typeof content.createdAt).toBe('string');
      expect(content.shares, name).toEqual([expectedFileItem(m)]);
      independentVerify(content.shares[0]);
      const reopened = await readItems(content);
      expect(reopened[0].error, name).toBeUndefined();
      // A file from the writer round-trips through the sync serializer.
      expect(JSON.parse(new KeyShares(reopened).toJson()).shares).toEqual([
        expectedFileItem(m),
      ]);
    }
  });

  it('bare payloads use writer owner, nonce + index and the instance domain; lookup when no operators', async () => {
    const dir = await newDir();
    const m1 = await make({ label: 'bare-1', nonce: 40 });
    const m2 = await make({ label: 'bare-2', nonce: 41 });
    const config = configFor('hoodi', operatorsFor(m1.ids));
    const path = join(dir, 'nested', 'bare.json');
    await writeKeysharesFile(config, {
      path,
      shares: [barePayload(m1), barePayload(m2)],
      ownerAddress: OWNER.toLowerCase(),
      nonce: 40,
    });
    expect(config.api.getOperators).toHaveBeenCalledWith({
      operatorIds: m1.ids.map(String),
    });
    const content = await readFileJson(path);
    expect(content.shares).toEqual([
      expectedFileItem(m1),
      expectedFileItem(m2),
    ]);
  });

  it('bare payloads on an instance outside the share network table are refused', async () => {
    const dir = await newDir();
    const m = fixture[0];
    for (const domain of [
      {
        chainId: 1,
        contractAddress: '0xDD9BC35aE942eF0cFa76930954a156B3fF30a4E1',
      },
      {
        chainId: 560048,
        contractAddress: '0x0000000000000000000000000000000000c0ffee',
      },
    ]) {
      const path = join(dir, `bare-${domain.chainId}.json`);
      await expectRejectedWrite(path, () =>
        writeKeysharesFile(configFor(domain), {
          path,
          shares: [barePayload(m)],
          ownerAddress: m.owner,
          nonce: m.nonce,
          operators: operatorsFor(m.ids),
        }),
      );
    }
  });

  it('bare payloads signed for another domain than the instance fail verification', async () => {
    const dir = await newDir();
    const stage = fixture[2];
    const path = await seedExisting(dir);
    await expectRejectedWrite(path, () =>
      writeKeysharesFile(configFor('hoodi'), {
        path,
        shares: [barePayload(stage)],
        ownerAddress: stage.owner,
        nonce: stage.nonce,
        operators: operatorsFor(stage.ids),
      }),
    );
  });

  it('requires writer owner and nonce for genuinely bare payloads', async () => {
    const dir = await newDir();
    const path = join(dir, 'missing.json');
    const m = fixture[0];
    const extras: WriterExtra[] = [
      {},
      { ownerAddress: m.owner },
      { nonce: m.nonce },
    ];
    for (const extra of extras) {
      await expectRejectedWrite(
        path,
        () =>
          writeKeysharesFile(configFor('hoodi'), {
            path,
            shares: [barePayload(m)],
            operators: operatorsFor(m.ids),
            ...extra,
          }),
        /writeKeysharesFile requires ownerAddress and nonce when shares contain payload-only keyshares\./,
      );
    }
  });

  it('rejects conflicting supplied writer context for metadata-bearing inputs', async () => {
    const dir = await newDir();
    const path = await seedExisting(dir);
    const m = fixture[1];
    const reopened = await KeySharesItem.fromJson(m.item);
    for (const share of [generatedPayload(m), reopened, expectedFileItem(m)]) {
      await expectRejectedWrite(
        path,
        () =>
          writeKeysharesFile(configFor('hoodi', operatorsFor(m.ids)), {
            path,
            shares: [share as never],
            ownerAddress: OTHER_OWNER,
            nonce: m.nonce,
          }),
        /differ/i,
      );
      await expectRejectedWrite(
        path,
        () =>
          writeKeysharesFile(configFor('hoodi', operatorsFor(m.ids)), {
            path,
            shares: [share as never],
            ownerAddress: m.owner,
            nonce: m.nonce + 1,
          }),
        /differ/i,
      );
    }
    // Equal supplied context is accepted (nonce + index rule).
    const out = join(dir, 'equal.json');
    await writeKeysharesFile(configFor('hoodi', operatorsFor(m.ids)), {
      path: out,
      shares: [generatedPayload(fixture[0]), generatedPayload(m)],
      ownerAddress: OWNER,
      nonce: fixture[0].nonce,
    });
    expect((await readFileJson(out)).shares).toEqual([
      expectedFileItem(fixture[0]),
      expectedFileItem(m),
    ]);
  });

  it('never completes incomplete claimed metadata from supplied writer defaults', async () => {
    const dir = await newDir();
    const path = await seedExisting(dir);
    const m = fixture[0];
    const noChain = clone(expectedFileItem(m));
    delete (noChain.data as Partial<FileItem['data']>).chainId;
    const noDomain = clone(expectedFileItem(m));
    delete (noDomain.data as Partial<FileItem['data']>).chainId;
    delete (noDomain.data as Partial<FileItem['data']>).contractAddress;
    const payloadNoContract = generatedPayload(m) as Record<string, unknown>;
    payloadNoContract.registration = {
      ...(payloadNoContract.registration as object),
    };
    delete (payloadNoContract.registration as Record<string, unknown>)
      .contractAddress;
    const payloadUndefined = { ...barePayload(m), registration: undefined };
    const itemNoDomain = await KeySharesItem.fromJson(noDomain);
    for (const [name, share] of [
      ['structured without chainId', noChain],
      ['structured without domain (incomplete metadata)', noDomain],
      ['payload registration without contract', payloadNoContract],
      ['payload with present undefined registration', payloadUndefined],
      ['item without domain (incomplete metadata)', itemNoDomain],
    ] as const) {
      await expectRejectedWrite(path, () =>
        writeKeysharesFile(configFor('hoodi', operatorsFor(m.ids)), {
          path,
          shares: [share as never],
          ownerAddress: m.owner,
          nonce: m.nonce,
          operators: operatorsFor(m.ids),
        }),
      ).catch((error) => {
        throw new Error(`${name}: ${error}`);
      });
    }
  });

  it('rejects wrong owner, nonce, domain, IDs and tampered bytes without touching the file', async () => {
    const dir = await newDir();
    const path = await seedExisting(dir);
    const m = fixture[0];
    const n = m.ids.length;
    const mutations: Array<[string, (f: FileItem) => void]> = [
      [
        'owner',
        (f) => {
          f.data.ownerAddress = OTHER_OWNER;
        },
      ],
      [
        'nonce',
        (f) => {
          f.data.ownerNonce += 1;
        },
      ],
      [
        'chainId',
        (f) => {
          f.data.chainId = 17000;
        },
      ],
      [
        'contract',
        (f) => {
          f.data.contractAddress = DOMAIN['hoodi-stage'].contractAddress;
        },
      ],
      [
        'operator id',
        (f) => {
          f.payload.operatorIds[0] = 12;
          f.data.operators[0].id = 12;
        },
      ],
      [
        'proof byte',
        (f) => {
          f.payload.sharesData = flipByte(
            f.payload.sharesData,
            SIG + (PK + ENC) * n + 3,
          );
        },
      ],
      [
        'ciphertext byte',
        (f) => {
          f.payload.sharesData = flipByte(
            f.payload.sharesData,
            SIG + PK * n + 1,
          );
        },
      ],
      [
        'sigma byte',
        (f) => {
          f.payload.sharesData = flipByte(f.payload.sharesData, 7);
        },
      ],
    ];
    for (const [name, mutate] of mutations) {
      const structured = clone(expectedFileItem(m));
      mutate(structured);
      const payload = {
        ...structured.payload,
        registration: {
          ownerAddress: structured.data.ownerAddress,
          ownerNonce: structured.data.ownerNonce,
          chainId: structured.data.chainId,
          contractAddress: structured.data.contractAddress,
        },
      };
      for (const share of [structured, payload]) {
        await expectRejectedWrite(path, () =>
          writeKeysharesFile(configFor('hoodi'), {
            path,
            shares: [share as never],
          }),
        ).catch((error) => {
          throw new Error(`${name}: ${error}`);
        });
      }
    }
    // Bare bytes verified against writer context: wrong owner or nonce fail.
    const wrongContext: WriterExtra[] = [
      { ownerAddress: OTHER_OWNER, nonce: m.nonce },
      { ownerAddress: m.owner, nonce: m.nonce + 1 },
    ];
    for (const extra of wrongContext) {
      await expectRejectedWrite(path, () =>
        writeKeysharesFile(configFor('hoodi'), {
          path,
          shares: [barePayload(m)],
          operators: operatorsFor(m.ids),
          ...extra,
        }),
      );
    }
  });

  it('a second-item failure rejects the whole collection before any file effect', async () => {
    const dir = await newDir();
    const existing = await seedExisting(dir);
    const fresh = join(dir, 'new-dir', 'fresh.json');
    const good = expectedFileItem(fixture[0]);
    const bad = clone(expectedFileItem(fixture[1]));
    bad.payload.sharesData = flipByte(
      bad.payload.sharesData,
      SIG + (PK + ENC) * 4 + 100,
    );
    const badPayload = generatedPayload(fixture[1]);
    badPayload.sharesData = bad.payload.sharesData;
    for (const path of [existing, fresh]) {
      for (const second of [bad, badPayload]) {
        await expectRejectedWrite(path, () =>
          writeKeysharesFile(configFor('hoodi', operatorsFor(fixture[1].ids)), {
            path,
            shares: [good, second as never],
          }),
        );
      }
    }
    expect(existsSync(join(dir, 'new-dir'))).toBe(false);
  });

  it('refuses legacy and mixed collections without writing', async () => {
    const dir = await newDir();
    const path = await seedExisting(dir);
    const legacyItem = await KeySharesItem.fromJson(legacyItemJson);
    expect(legacyItem.error).toBeUndefined();
    const pop = generatedPayload(fixture[0]);
    const cases: Array<[string, unknown[], WriterExtra]> = [
      ['legacy item', [legacyItem], {}],
      ['legacy structured', [legacyItemJson], {}],
      [
        'legacy bare payload',
        [legacyItemJson.payload],
        {
          ownerAddress: legacyItemJson.data.ownerAddress,
          nonce: legacyItemJson.data.ownerNonce,
          operators: legacyItemJson.data.operators,
        },
      ],
      ['mixed PoP then legacy', [pop, legacyItem], {}],
      ['mixed legacy then PoP', [legacyItemJson, pop], {}],
    ];
    for (const [name, shares, extra] of cases) {
      await expectRejectedWrite(
        path,
        () =>
          writeKeysharesFile(configFor('hoodi'), {
            path,
            shares: shares as never[],
            ...extra,
          }),
        /legacy/i,
      ).catch((error) => {
        throw new Error(`${name}: ${error}`);
      });
    }
  });

  it('writes the checked snapshot even if the caller mutates inputs during operator lookup', async () => {
    const dir = await newDir();
    const m = fixture[0];
    const original = barePayload(m);
    const share = barePayload(m);
    const item = await KeySharesItem.fromJson(fixture[1].item);
    const config = configFor('hoodi', operatorsFor(m.ids));
    (config.api.getOperators as ReturnType<typeof vi.fn>).mockImplementation(
      async () => {
        share.sharesData = flipByte(share.sharesData, 500);
        item.data.ownerNonce = 999;
        return {
          blockNumber: 1,
          operators: operatorsFor(m.ids).map((o) => ({
            id: String(o.id),
            publicKey: Buffer.from(o.operatorKey, 'base64').toString('utf-8'),
          })),
        };
      },
    );
    const path = join(dir, 'race.json');
    let rejected = false;
    try {
      await writeKeysharesFile(config, {
        path,
        shares: [share, item],
        ownerAddress: m.owner,
        nonce: m.nonce,
      });
    } catch {
      rejected = true;
    }
    if (rejected) {
      expect(existsSync(path)).toBe(false);
    } else {
      const content = await readFileJson(path);
      expect(content.shares[0].payload.sharesData).toBe(original.sharesData);
      expect(content.shares[1]).toEqual(expectedFileItem(fixture[1]));
      content.shares.forEach(independentVerify);
    }
  });

  it('writes from real sdk.utils.generateKeyShares-shaped output across a wrapped nonce', async () => {
    const dir = await newDir();
    const made = [
      await make({ label: 'wrap-0', nonce: 65535 }),
      await make({ label: 'wrap-1', nonce: 65536 }),
      await make({ label: 'wrap-2', nonce: 65537 }),
    ];
    const path = join(dir, 'wrap.json');
    await writeKeysharesFile(configFor('hoodi', operatorsFor(made[0].ids)), {
      path,
      shares: made.map(generatedPayload),
    });
    const content = await readFileJson(path);
    expect(content.shares.map((s: FileItem) => s.data.ownerNonce)).toEqual([
      65535, 65536, 65537,
    ]);
    content.shares.forEach(independentVerify);
    const items = await readItems(content);
    expect(items.every((i) => i.error === undefined)).toBe(true);
  });
});

describe('pop file seeded sweep', () => {
  it('seed 0x53535650: layouts, sizes, domains, nonces, sources and mutations', async () => {
    const rand = prng(SEED);
    const pick = <T>(values: readonly T[]): T =>
      values[Math.floor(rand() * values.length)];
    const sizes = [4, 7, 10, 13] as const;
    const networks: NetworkName[] = ['hoodi', 'hoodi-stage'];
    const cells = sizes.flatMap((n) =>
      networks.map((network) => ({ n, network })),
    );
    // Deterministic Fisher-Yates over the eight (size, network) cells.
    for (let i = cells.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const nonces = [0, 1, 65535, 65536, 65537, 131073, 2 ** 40 + 3];
    const sources = ['item', 'generated', 'structured', 'bare'] as const;
    const mutationKinds = [
      'owner',
      'nonce',
      'chainId',
      'contract',
      'operatorIds',
      'proof',
      'ciphertext',
      'sigma',
    ] as const;
    const coverage = {
      size: new Map<number, number>(),
      network: new Map<string, number>(),
      source: new Map<string, number>(),
      mutation: new Map<string, number>(),
      wrapped: 0,
      unwrapped: 0,
      rejectedWrites: 0,
      rejectedReads: 0,
    };
    const bump = <K>(map: Map<K, number>, key: K) =>
      map.set(key, (map.get(key) ?? 0) + 1);
    const dir = await newDir();

    for (let k = 0; k < cells.length; k += 1) {
      const { n, network } = cells[k];
      const ids = new Set<number>();
      while (ids.size < n) ids.add(1 + Math.floor(rand() * 2 ** 40));
      const nonce = k < nonces.length ? nonces[k] : pick(nonces);
      const ownerBytes = new Uint8Array(20).map(() => Math.floor(rand() * 256));
      const owner = getAddress(bytesToHex(ownerBytes));
      const source = sources[k % sources.length];
      const mutation = mutationKinds[k % mutationKinds.length];
      const m = await make({
        label: `sweep-${k}-${rand()}`,
        ids: [...ids],
        owner,
        nonce,
        network,
      });
      bump(coverage.size, n);
      bump(coverage.network, network);
      bump(coverage.source, source);
      bump(coverage.mutation, mutation);
      if (nonce >= 65536) coverage.wrapped += 1;
      else coverage.unwrapped += 1;

      // Valid write and reopen.
      const path = join(dir, `sweep-${k}.json`);
      const config = configFor(network, operatorsFor(m.ids));
      const share =
        source === 'item'
          ? m.item
          : source === 'generated'
            ? generatedPayload(m)
            : source === 'structured'
              ? expectedFileItem(m)
              : barePayload(m);
      await writeKeysharesFile(config, {
        path,
        shares: [share as never],
        ...(source === 'bare' ? { ownerAddress: owner, nonce } : {}),
      });
      const content = await readFileJson(path);
      expect(content.version).toBe('v2.0.0');
      expect(content.shares).toEqual([expectedFileItem(m)]);
      expect(hexToBytes(content.shares[0].payload.sharesData).length).toBe(
        popLength(n),
      );
      expect(popLength(n)).not.toBe(legacyLength(n));
      expect(content.shares[0].payload.operatorIds).toEqual(
        [...m.ids].sort((a, b) => a - b),
      );
      independentVerify(content.shares[0]);
      const [reopened] = await readItems(content);
      expect(reopened.error).toBeUndefined();

      // One mismatched-context or tampered-byte mutation: reader fails,
      // writer refuses and the valid file written above stays byte-identical.
      const bad = clone(expectedFileItem(m));
      const proofs = SIG + (PK + ENC) * n;
      switch (mutation) {
        case 'owner':
          bad.data.ownerAddress = OWNER;
          break;
        case 'nonce':
          bad.data.ownerNonce += 1;
          break;
        case 'chainId':
          bad.data.chainId = 560049;
          break;
        case 'contract':
          bad.data.contractAddress =
            network === 'hoodi'
              ? DOMAIN['hoodi-stage'].contractAddress
              : DOMAIN.hoodi.contractAddress;
          break;
        case 'operatorIds': {
          const last = n - 1;
          const bumped = bad.payload.operatorIds[last] + 1;
          bad.payload.operatorIds[last] = bumped;
          bad.data.operators[last].id = bumped;
          break;
        }
        case 'proof':
          bad.payload.sharesData = flipByte(
            bad.payload.sharesData,
            proofs + Math.floor(rand() * SIG * n),
          );
          break;
        case 'ciphertext':
          bad.payload.sharesData = flipByte(
            bad.payload.sharesData,
            SIG + PK * n + Math.floor(rand() * ENC * n),
          );
          break;
        case 'sigma':
          bad.payload.sharesData = flipByte(
            bad.payload.sharesData,
            Math.floor(rand() * SIG),
          );
          break;
      }
      const [badRead] = await readItems(v2File([bad]));
      expect(badRead.error, `${k} ${mutation}`).toBeInstanceOf(
        SSVKeysException,
      );
      coverage.rejectedReads += 1;
      const before = await expectRejectedWrite(path, () =>
        writeKeysharesFile(config, { path, shares: [bad as never] }),
      );
      expect(before).not.toBe('absent');
      coverage.rejectedWrites += 1;
    }

    expect([...coverage.size.keys()].sort((a, b) => a - b)).toEqual([
      4, 7, 10, 13,
    ]);
    sizes.forEach((n) => expect(coverage.size.get(n)).toBe(2));
    expect(coverage.network.get('hoodi')).toBe(4);
    expect(coverage.network.get('hoodi-stage')).toBe(4);
    sources.forEach((s) => expect(coverage.source.get(s)).toBe(2));
    mutationKinds.forEach((kind) =>
      expect(coverage.mutation.get(kind)).toBe(1),
    );
    expect(coverage.wrapped).toBeGreaterThanOrEqual(3);
    expect(coverage.unwrapped).toBeGreaterThanOrEqual(3);
    expect(coverage.rejectedReads).toBe(8);
    expect(coverage.rejectedWrites).toBe(8);
    console.log(
      `sweep seed=0x${SEED.toString(16)} cells=${cells.length} ` +
        `sizes=${JSON.stringify([...coverage.size])} ` +
        `networks=${JSON.stringify([...coverage.network])} ` +
        `sources=${JSON.stringify([...coverage.source])} ` +
        `mutations=${JSON.stringify([...coverage.mutation])} ` +
        `wrapped=${coverage.wrapped} unwrapped=${coverage.unwrapped} ` +
        `rejectedReads=${coverage.rejectedReads} rejectedWrites=${coverage.rejectedWrites}`,
    );
  });
});

// ---------------------------------------------------------------------------
// An async structured reader takes one owned copy of its input synchronously
// at entry. Caller mutation after the call starts and before it settles, or
// after it returns, never reaches the verification or the returned items. The
// oracle for "the pre-mutation input" is a separate stable read of an
// untouched clone (benign control) and, for PoP items, the item built from the
// creation inputs.
// ---------------------------------------------------------------------------

/** Mutable view of a structured keyshares item input. */
type MutableInput = {
  data: Record<string, unknown> & {
    operators: { id: number; operatorKey: string }[];
  };
  payload: { sharesData: string; publicKey: string; operatorIds: number[] };
};

const OTHER_PUBLIC_KEY = `0x${'a5'.repeat(48)}`;

const ITEM_MUTATIONS: Array<[string, (item: MutableInput) => void]> = [
  [
    'payload.operatorIds[i]',
    (item) => {
      item.payload.operatorIds.forEach((_, i, ids) => {
        ids[i] = 900 + i;
      });
    },
  ],
  [
    'payload.sharesData',
    (item) => {
      item.payload.sharesData = flipByte(item.payload.sharesData, 10);
    },
  ],
  [
    'payload.publicKey',
    (item) => {
      item.payload.publicKey = OTHER_PUBLIC_KEY;
    },
  ],
  [
    'data.ownerNonce',
    (item) => {
      item.data.ownerNonce = Number(item.data.ownerNonce) + 1;
    },
  ],
  [
    'data.chainId',
    (item) => {
      item.data.chainId = 1;
    },
  ],
  [
    'data.contractAddress',
    (item) => {
      item.data.contractAddress = OTHER_OWNER;
    },
  ],
  [
    'data.operators',
    (item) => {
      item.data.operators[0].operatorKey = RSA[12].operatorKey;
      item.data.operators[0].id = 777;
      item.data.operators.reverse();
    },
  ],
];

const mutateAll = (item: MutableInput) => {
  for (const [, mutate] of ITEM_MUTATIONS) mutate(item);
};

/** `toJson()`, or the thrown message (a changed PoP item throws). */
const serialized = (item: KeySharesItem): string => {
  try {
    return item.toJson();
  } catch (error) {
    return `THROWS ${(error as Error).message}`;
  }
};

type ReaderSource = {
  name: string;
  layout: 'pop' | 'legacy';
  /** A fresh, independent structured input. */
  input: () => any;
  read: (input: any) => Promise<KeySharesItem[]>;
  items: (input: any) => MutableInput[];
  /** Independent expected file items (PoP only). */
  expected?: () => FileItem[];
};

const legacyShares = () =>
  clone(validLegacyFile.shares.slice(0, 2)) as unknown as MutableInput[];

const READER_SOURCES: ReaderSource[] = [
  {
    name: 'KeySharesItem.fromJson v2.0.0 item',
    layout: 'pop',
    input: () => clone(expectedFileItem(fixture[0])),
    read: async (input) => [await KeySharesItem.fromJson(input)],
    items: (input) => [input],
    expected: () => [expectedFileItem(fixture[0])],
  },
  {
    name: 'KeySharesItem.fromJson legacy item',
    layout: 'legacy',
    input: () => legacyShares()[0],
    read: async (input) => [await KeySharesItem.fromJson(input)],
    items: (input) => [input],
  },
  {
    name: 'KeyShares.fromJson v2.0.0 file',
    layout: 'pop',
    input: () =>
      clone(
        v2File([expectedFileItem(fixture[0]), expectedFileItem(fixture[1])]),
      ),
    read: readItems,
    items: (input) => input.shares,
    expected: () => [
      expectedFileItem(fixture[0]),
      expectedFileItem(fixture[1]),
    ],
  },
  {
    name: 'KeyShares.fromJson v1.1.0 legacy file',
    layout: 'legacy',
    input: () => ({
      version: validLegacyFile.version,
      createdAt: validLegacyFile.createdAt,
      shares: legacyShares(),
    }),
    read: readItems,
    items: (input) => input.shares,
  },
];

/** Every returned item is error-free and equals the untouched baseline read. */
const expectPreMutation = async (
  source: ReaderSource,
  read: KeySharesItem[],
) => {
  const baseline = await source.read(source.input());
  expect(read.length).toBe(baseline.length);
  read.forEach((item, k) => {
    expect(item.error, `item ${k} error`).toBeUndefined();
    expect(serialized(item), `item ${k}`).toBe(serialized(baseline[k]));
  });
  if (source.expected) {
    const expected = source.expected();
    read.forEach((item, k) => {
      expect(JSON.parse(item.toJson()), `item ${k} schema`).toEqual(
        expected[k],
      );
    });
  }
};

/** Serializes, reads back error-free, and serializes identically. */
const expectRoundTrip = async (source: ReaderSource, read: KeySharesItem[]) => {
  for (const item of read) {
    const again = await KeySharesItem.fromJson(item.toJson());
    expect(again.error).toBeUndefined();
    expect(again.toJson()).toBe(item.toJson());
  }
  if (source.layout === 'pop') {
    const file = new KeyShares(read).toJson();
    const reread = await readItems(file);
    expect(reread.map((item) => item.error)).toEqual(read.map(() => undefined));
    expect(reread.map((item) => item.toJson())).toEqual(
      read.map((item) => item.toJson()),
    );
  }
};

/** Later caller mutation after return leaves every returned item unchanged. */
const expectDetached = (
  source: ReaderSource,
  input: any,
  read: KeySharesItem[],
) => {
  const before = read.map(serialized);
  source.items(input).forEach(mutateAll);
  if (Array.isArray(input.shares)) {
    input.shares.reverse();
    input.shares.push(clone(input.shares[0]));
  }
  expect(read.map(serialized)).toEqual(before);
};

describe('pop file structured reader ownership', () => {
  describe.each(READER_SOURCES)('$name', (source) => {
    it('benign control: an unmutated read is error-free, stable and round-trips', async () => {
      const read = await source.read(source.input());
      await expectPreMutation(source, read);
      await expectRoundTrip(source, read);
    });

    it('mutating the input after the read returns does not change the result', async () => {
      const input = source.input();
      const read = await source.read(input);
      expectDetached(source, input, read);
    });

    it.each(ITEM_MUTATIONS)(
      'mutating %s while the read is pending does not reach the result',
      async (_name, mutate) => {
        const input = source.input();
        const pending = source.read(input);
        source.items(input).forEach(mutate);
        const read = await pending;
        await expectPreMutation(source, read);
        await expectRoundTrip(source, read);
      },
    );
  });

  describe.each(READER_SOURCES.filter((s) => s.read === readItems))(
    '$name shares[] entries',
    (source) => {
      const another = () =>
        source.layout === 'pop'
          ? clone(expectedFileItem(fixture[2]))
          : (clone(validLegacyFile.shares[2]) as unknown as MutableInput);

      it('replacing a shares[] entry while the read is pending does not reach the result', async () => {
        const input = source.input();
        const pending = source.read(input);
        input.shares[1] = another();
        input.shares[0] = another();
        const read = await pending;
        await expectPreMutation(source, read);
        await expectRoundTrip(source, read);
      });

      it('appending a shares[] entry while the read is pending does not reach the result', async () => {
        const input = source.input();
        const pending = source.read(input);
        input.shares.push(another());
        const read = await pending;
        await expectPreMutation(source, read);
        await expectRoundTrip(source, read);
      });
    },
  );
});

describe('pop file structured input ownership: writer and pre-registration (sweep)', () => {
  it('the writer resolves operators from the call-time input, not later caller state', async () => {
    const dir = await newDir();
    const m = fixture[0];
    const provided = operatorsFor(m.ids);
    const share = barePayload(m);
    const path = join(dir, 'provided.json');
    const pending = writeKeysharesFile(configFor('hoodi'), {
      path,
      shares: [share],
      ownerAddress: m.owner,
      nonce: m.nonce,
      operators: provided,
    });
    provided.forEach((operator) => {
      operator.operatorKey = RSA[12].operatorKey;
    });
    share.operatorIds[0] = 999;
    await pending;
    const content = await readFileJson(path);
    expect(content.shares).toEqual([expectedFileItem(m)]);
    content.shares.forEach(independentVerify);

    const lookupShare = barePayload(m);
    const lookupConfig = configFor('hoodi', operatorsFor(m.ids));
    const lookupPath = join(dir, 'lookup.json');
    const lookup = writeKeysharesFile(lookupConfig, {
      path: lookupPath,
      shares: [lookupShare],
      ownerAddress: m.owner,
      nonce: m.nonce,
    });
    lookupShare.operatorIds.forEach((_, i, ids) => {
      ids[i] = 900 + i;
    });
    await lookup;
    expect(lookupConfig.api.getOperators).toHaveBeenCalledWith({
      operatorIds: m.ids.map(String),
    });
    expect((await readFileJson(lookupPath)).shares).toEqual([
      expectedFileItem(m),
    ]);
  });

  const preRegistrationConfig = (
    m: Made,
    duringLookup: () => void,
  ): ConfigReturnType => {
    const config = configFor(m.network) as any;
    config.walletClient = { account: { address: m.owner } };
    config.contract = {
      ssv: {
        read: { getValidatorsPerOperatorLimit: vi.fn().mockResolvedValue(500) },
      },
    };
    config.api.getOperators = vi.fn().mockImplementation(async () => {
      duringLookup();
      return {
        blockNumber: 1,
        operators: operatorsFor(m.ids).map((o) => ({
          id: String(o.id),
          publicKey: o.operatorKey,
          validatorCount: '0',
          isPrivate: false,
          whitelisted: [],
          whitelistedContract: '0x0000000000000000000000000000000000000000',
        })),
      };
    });
    config.api.getOwnerNonce = vi
      .fn()
      .mockResolvedValue({ blockNumber: 1, nonce: m.nonce });
    config.api.getValidator = vi
      .fn()
      .mockResolvedValue({ blockNumber: 1, validator: null });
    return config as ConfigReturnType;
  };

  it('pre-registration classifies and returns the call-time direct item and payloads', async () => {
    const { validateSharesPreRegistration } =
      await import('@/libs/utils/methods/keyshares');
    const m = fixture[0];

    const item = await KeySharesItem.fromJson(clone(expectedFileItem(m)));
    const itemConfig = preRegistrationConfig(m, () => {
      mutateAll(item as unknown as MutableInput);
    });
    const fromItem = await validateSharesPreRegistration(itemConfig, {
      keyshares: item,
      operatorIds: m.ids.map(String),
      ownerAddress: m.owner as `0x${string}`,
    });
    expect(fromItem.available.length).toBe(1);
    expect(fromItem.incorrect).toEqual([]);
    expect(JSON.parse(fromItem.available[0].toJson())).toEqual(
      expectedFileItem(m),
    );
    expect(itemConfig.api.getValidator).toHaveBeenCalledWith({
      id: m.item.payload.publicKey,
    });
    const afterItem = serialized(fromItem.available[0]);
    item.payload.operatorIds[1] = 555;
    expect(serialized(fromItem.available[0])).toBe(afterItem);

    const payload = generatedPayload(m);
    const payloadConfig = preRegistrationConfig(m, () => {
      payload.sharesData = flipByte(payload.sharesData, 10);
      payload.operatorIds[0] = 999;
      payload.registration.ownerNonce = m.nonce + 1;
    });
    const fromPayload = await validateSharesPreRegistration(payloadConfig, {
      keyshares: [payload],
      operatorIds: m.ids.map(String),
      ownerAddress: m.owner as `0x${string}`,
    });
    expect(fromPayload.available.length).toBe(1);
    const returned = fromPayload.available[0];
    expect(returned.payload.sharesData).toBe(m.item.payload.sharesData);
    expect(returned.payload.operatorIds).toEqual(m.ids);
    expect(returned.data.ownerNonce).toBe(m.nonce);
  });

  it('validateKeysharesJSON checks the call-time operators and file', async () => {
    const { validateKeysharesJSON } =
      await import('@/libs/utils/methods/keyshares');
    const m = fixture[0];
    const operators = operatorsFor(m.ids).map((o) => ({
      id: String(o.id),
      publicKey: o.operatorKey,
    }));
    const keyshares = clone(v2File([expectedFileItem(m)]));
    const pending = validateKeysharesJSON({
      account: m.owner as `0x${string}`,
      operators,
      keyshares,
    });
    operators.forEach((operator, i) => {
      operator.id = String(900 + i);
      operator.publicKey = RSA[12].operatorKey;
    });
    keyshares.shares[0].data.ownerNonce = m.nonce + 1;
    const shares = await pending;
    expect(shares.map((share) => share.error)).toEqual([undefined]);
    expect(JSON.parse(shares[0].toJson())).toEqual(expectedFileItem(m));
  });
});
