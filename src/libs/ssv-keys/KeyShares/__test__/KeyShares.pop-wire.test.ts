/**
 * Checks: PoP wire codec and ordered verifier.
 *
 * Oracle: the node (`eth/sharepop`, `eth/eventhandler`,
 * `protocol/v2/types.ValidateSharePublicKeys`) and its independent vectors,
 * copied byte for byte to `mock-key-shares/pop-vectors.json`.
 *
 * Test names start with `layout`, `message` / `nonce` or `verifier` so that
 * each group can be selected with `-t`.
 *
 * Every SDK module that loads the BLS library is imported dynamically, after
 * a gate is installed on `bls.init`, so that the cold-start check observes a
 * real uninitialized library. Payloads are built here with an independent
 * preimage implementation and the real BLS library; nothing below reuses the
 * SDK's own preimage to produce an expectation.
 */
import { createHash } from 'node:crypto';
import bls from 'bls-eth-wasm';
import type { SecretKeyType } from 'bls-eth-wasm';
import {
  bytesToHex,
  getAddress,
  hexToBytes,
  keccak256,
  toBytes,
  type Hex,
} from 'viem';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { OwnerNonceFormatError } from '@/libs/ssv-keys/exceptions/keystore';
// Type-only: erased at runtime; the module itself is loaded dynamically below.
import type * as SharePopModule from '@/libs/ssv-keys/share-pop';
import legacyItem from './mock-key-shares/item-with-operators.json';
import kat from './mock-key-shares/pop-vectors.json';

// ---------------------------------------------------------------------------
// Cold-start gate: hold BLS initialization until the cold check releases it.
// ---------------------------------------------------------------------------

type BlsInit = (curve?: number) => Promise<void>;
const blsObject = bls as unknown as {
  init: BlsInit;
  deserializeHexStrToPublicKey?: unknown;
};
const coldAtLoad = typeof blsObject.deserializeHexStrToPublicKey !== 'function';
const realInit = blsObject.init;
let initCalls = 0;
let releaseInit: () => void = () => undefined;
const initGate = new Promise<void>((resolve) => {
  releaseInit = resolve;
});
blsObject.init = async (curve?: number) => {
  initCalls += 1;
  await initGate;
  return realInit(curve);
};

const { KeySharesItem } =
  await import('@/libs/ssv-keys/KeyShares/KeySharesItem');
type SharePop = typeof SharePopModule;
let loadedPop: SharePop | undefined;
let popLoadError: unknown;
try {
  loadedPop = await import('@/libs/ssv-keys/share-pop');
} catch (error) {
  popLoadError = error;
}
const pop = (): SharePop => {
  if (!loadedPop) {
    throw popLoadError ?? new Error('share-pop module did not load');
  }
  return loadedPop;
};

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
    i < 500 && typeof blsObject.deserializeHexStrToPublicKey !== 'function';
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

const SEED = 0x53535650;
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
const COUNTS = [4, 7, 10, 13] as const;
const POP_LENGTHS: Record<number, number> = {
  4: 1696,
  7: 2896,
  10: 4096,
  13: 5296,
};
const LEGACY_LENGTHS: Record<number, number> = {
  4: 1312,
  7: 2224,
  10: 3136,
  13: 4048,
};

const OWNER = '0xe25583099ba105d9ec0a67f5ae86d90e50036425';
const DOMAINS = {
  hoodi: {
    chainId: 560048n,
    contractAddress: '0x80b1D93D1b27d0C2f6Bf11F8A29337537De575d2',
  },
  stage: {
    chainId: 560048n,
    contractAddress: '0xA1563c18f5d95E82c5BA0512416722EA8243Ae27',
  },
  mainnet: {
    chainId: 1n,
    contractAddress: '0xDD9BC35aE942eF0cFa76930954a156B3fF30a4E1',
  },
  devnet: {
    chainId: 3151908n,
    contractAddress: '0xBFfF570853d97636b78ebf262af953308924D3D8',
  },
} as const;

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
const hex = (data: Uint8Array): Hex => bytesToHex(data);
const unhex = (value: string): Uint8Array =>
  hexToBytes((value.startsWith('0x') ? value : `0x${value}`) as Hex);
const base64 = (data: Uint8Array) => Buffer.from(data).toString('base64');
const patterned = (length: number, salt: number): Uint8Array =>
  Uint8Array.from({ length }, (_, j) => (salt * 29 + j * 13 + 7) & 0xff);

interface ReferenceRegistration {
  chainId: bigint;
  contractAddress: string;
  ownerAddress: string;
  nonce16: number;
  validatorPublicKey: Uint8Array;
}

/** The PoP message preimage, field by field, big-endian. */
const referencePreimage = (
  r: ReferenceRegistration,
  sharePublicKey: Uint8Array,
  operatorId: bigint,
  encryptedKey: Uint8Array,
): Uint8Array =>
  concat(
    new TextEncoder().encode('SSV_SHARE_POP_V1'),
    u64be(r.chainId),
    unhex(r.contractAddress),
    unhex(r.ownerAddress),
    u16be(r.nonce16),
    r.validatorPublicKey,
    sharePublicKey,
    u64be(operatorId),
    keccak(encryptedKey),
  );

const sigmaMessage = (owner: string, nonce16: number): Uint8Array =>
  keccak(toBytes(`${getAddress(owner)}:${nonce16}`));

const secretFrom = (label: string): SecretKeyType => {
  const sk = new bls.SecretKey();
  sk.setLittleEndianMod(keccak(toBytes(label)));
  return sk;
};
const randomSecret = (): SecretKeyType => {
  const sk = new bls.SecretKey();
  sk.setByCSPRNG();
  return sk;
};
const blsId = (value: number | bigint) => {
  const id = new bls.Id();
  id.setStr(BigInt(value).toString(10));
  return id;
};

interface Parts {
  signature: Uint8Array;
  sharePublicKeys: Uint8Array[];
  encryptedKeys: Uint8Array[];
  proofs: Uint8Array[];
}
const assemble = (p: Parts): Uint8Array =>
  concat(p.signature, ...p.sharePublicKeys, ...p.encryptedKeys, ...p.proofs);
const cloneParts = (p: Parts): Parts => ({
  signature: p.signature.slice(),
  sharePublicKeys: p.sharePublicKeys.map((b) => b.slice()),
  encryptedKeys: p.encryptedKeys.map((b) => b.slice()),
  proofs: p.proofs.map((b) => b.slice()),
});

interface Context {
  chainId: bigint;
  contractAddress: string;
  ownerAddress: string;
  ownerNonce: number | bigint;
  validatorPublicKey: string;
  operatorIds: Array<number | bigint>;
}

interface FixtureOptions {
  operatorIds: ReadonlyArray<number | bigint>;
  ownerAddress?: string;
  ownerNonce?: number | bigint;
  domain?: { chainId: bigint; contractAddress: string };
  /** Polynomial degree; the valid degree is quorum - 1. */
  degree?: number;
  /** Deterministic secrets when set, CSPRNG otherwise. */
  label?: string;
  salt?: number;
}

interface Fixture {
  sharesData: Uint8Array;
  context: Context;
  parts: Parts;
  coefficients: SecretKeyType[];
  shareSecrets: SecretKeyType[];
  registration: ReferenceRegistration;
  ids: bigint[];
}

const quorumOf = (n: number) => n - (n - 1) / 3;

const buildFixture = (o: FixtureOptions): Fixture => {
  const ids = o.operatorIds.map((id) => BigInt(id));
  const n = ids.length;
  const degree = o.degree ?? quorumOf(n) - 1;
  const ownerAddress = o.ownerAddress ?? OWNER;
  const ownerNonce = o.ownerNonce ?? 7;
  const domain = o.domain ?? DOMAINS.hoodi;
  const coefficients = Array.from({ length: degree + 1 }, (_, c) =>
    o.label ? secretFrom(`${o.label}/coefficient/${c}`) : randomSecret(),
  );
  const validatorPublicKey = coefficients[0].getPublicKey().serialize();
  const shareSecrets = ids.map((id) => {
    const share = new bls.SecretKey();
    share.share(coefficients, blsId(id));
    return share;
  });
  const nonce16 = Number(BigInt(ownerNonce) % 65536n);
  const registration: ReferenceRegistration = {
    chainId: domain.chainId,
    contractAddress: domain.contractAddress,
    ownerAddress,
    nonce16,
    validatorPublicKey,
  };
  const sharePublicKeys = shareSecrets.map((s) => s.getPublicKey().serialize());
  const encryptedKeys = ids.map((_, i) => patterned(ENC, (o.salt ?? 0) + i));
  const parts: Parts = {
    signature: coefficients[0]
      .sign(sigmaMessage(ownerAddress, nonce16))
      .serialize(),
    sharePublicKeys,
    encryptedKeys,
    proofs: shareSecrets.map((s, i) =>
      s
        .sign(
          keccak(
            referencePreimage(
              registration,
              sharePublicKeys[i],
              ids[i],
              encryptedKeys[i],
            ),
          ),
        )
        .serialize(),
    ),
  };
  return {
    sharesData: assemble(parts),
    context: {
      chainId: domain.chainId,
      contractAddress: domain.contractAddress,
      ownerAddress,
      ownerNonce,
      validatorPublicKey: hex(validatorPublicKey),
      operatorIds: [...o.operatorIds],
    },
    parts,
    coefficients,
    shareSecrets,
    registration,
    ids,
  };
};

const signProof = (
  f: Fixture,
  i: number,
  overrides: Partial<ReferenceRegistration> = {},
  secret: SecretKeyType = f.shareSecrets[i],
  sharePublicKey: Uint8Array = f.parts.sharePublicKeys[i],
): Uint8Array =>
  secret
    .sign(
      keccak(
        referencePreimage(
          { ...f.registration, ...overrides },
          sharePublicKey,
          f.ids[i],
          f.parts.encryptedKeys[i],
        ),
      ),
    )
    .serialize();

const withParts = (f: Fixture, edit: (p: Parts) => void): Uint8Array => {
  const parts = cloneParts(f.parts);
  edit(parts);
  return assemble(parts);
};

/** Replace share i with an independent key and a proof that is valid for it. */
const offPolynomialShare = (f: Fixture, i: number) => {
  const secret = randomSecret();
  const sharePublicKey = secret.getPublicKey().serialize();
  return {
    sharePublicKey,
    proof: signProof(f, i, {}, secret, sharePublicKey),
  };
};

const identityG1 = Uint8Array.from([0xc0, ...new Uint8Array(PK - 1)]);
const identityG2 = Uint8Array.from([0xc0, ...new Uint8Array(SIG - 1)]);

const verify = (sharesData: Uint8Array | string, context: unknown) =>
  pop().verifySharePoP(sharesData, context as Context);

interface ExpectedFailure {
  step: string;
  operatorId?: number | bigint;
}
const expectRejected = async (
  sharesData: Uint8Array | string,
  context: unknown,
  expected: ExpectedFailure,
) => {
  const error = await verify(sharesData, context).then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, `expected a ${expected.step} failure`).toBeInstanceOf(
    pop().SharePoPVerificationError,
  );
  const e = error as {
    failedStep: string;
    operatorId?: bigint;
    message: string;
  };
  expect(e.failedStep).toBe(expected.step);
  expect(e.message).toContain(expected.step);
  if (expected.operatorId === undefined) {
    expect(e.operatorId).toBeUndefined();
  } else {
    expect(e.operatorId).toBe(BigInt(expected.operatorId));
    expect(e.message).toContain(`operator ${BigInt(expected.operatorId)}`);
  }
  return error as InstanceType<SharePop['SharePoPVerificationError']>;
};
const expectAccepted = async (
  sharesData: Uint8Array | string,
  context: unknown,
) => {
  const result = await verify(sharesData, context);
  expect(result.steps).toEqual(STEPS);
  return result;
};

// ---------------------------------------------------------------------------
// Cold calls, started before BLS is ready.
// ---------------------------------------------------------------------------

/**
 * A fixed valid PoP payload (4 operators, one ID above 2^32) built by
 * `buildFixture` with label `cp1/cold`; the cold check rebuilds it after
 * initialization and requires byte equality.
 */
const COLD_IDS = [11, 22, 33, 1099511627779] as const;
const COLD_SHARES_DATA: Hex =
  '0xaa09526a3bf0dd716bae02e9314f22a8c8019eabec6d25734c8a7c040c37945c89a1e1f9921b8e75324531b81517926f07165b9420d904655a6c3831980fe1ebef656aac7d21d806d2720232dcf6cd7d96f87e7cd77bfb392cd28f024e0d26d284df775ff61ac234abb339544c64100bb39897450e45a9b54bebea17271e2a011bee2bb51c3dc510eff1661459c09fe7b02e836fed862fdc9af4984b76c9d0ed257ba6a23ff9cbff278e66927622c8430a657e99decb5b204b8d2faf4c907fb8b5af1e77a1cb0aa585118d34e9974c3874af8e8a739e70c205b6f43f90581a7992513977cad57299b0460ff6bf12c227a4586a5eb118745da665fca6bcbe2fbc8c70bb676a6162f74cfaad35c1ea0e1fd87647b9201c441462935c37522bcf260714212e3b4855626f7c8996a3b0bdcad7e4f1fe0b1825323f4c596673808d9aa7b4c1cedbe8f5020f1c293643505d6a7784919eabb8c5d2dfecf90613202d3a4754616e7b8895a2afbcc9d6e3f0fd0a1724313e4b5865727f8c99a6b3c0cddae7f4010e1b2835424f5c697683909daab7c4d1deebf805121f2c394653606d7a8794a1aebbc8d5e2effc091623303d4a5764717e8b98a5b2bfccd9e6f3000d1a2734414e5b6875828f9ca9b6c3d0ddeaf704111e2b3845525f6c798693a0adbac7d4e1eefb0815222f3c495663707d8a97a4b1becbd8e5f2ff0c192633404d5a6774818e9ba8b5c2cfdce9f603101d2a3744515e6b7885929facb9c6d3e0edfa24313e4b5865727f8c99a6b3c0cddae7f4010e1b2835424f5c697683909daab7c4d1deebf805121f2c394653606d7a8794a1aebbc8d5e2effc091623303d4a5764717e8b98a5b2bfccd9e6f3000d1a2734414e5b6875828f9ca9b6c3d0ddeaf704111e2b3845525f6c798693a0adbac7d4e1eefb0815222f3c495663707d8a97a4b1becbd8e5f2ff0c192633404d5a6774818e9ba8b5c2cfdce9f603101d2a3744515e6b7885929facb9c6d3e0edfa0714212e3b4855626f7c8996a3b0bdcad7e4f1fe0b1825323f4c596673808d9aa7b4c1cedbe8f5020f1c293643505d6a7784919eabb8c5d2dfecf90613202d3a4754616e7b8895a2afbcc9d6e3f0fd0a17414e5b6875828f9ca9b6c3d0ddeaf704111e2b3845525f6c798693a0adbac7d4e1eefb0815222f3c495663707d8a97a4b1becbd8e5f2ff0c192633404d5a6774818e9ba8b5c2cfdce9f603101d2a3744515e6b7885929facb9c6d3e0edfa0714212e3b4855626f7c8996a3b0bdcad7e4f1fe0b1825323f4c596673808d9aa7b4c1cedbe8f5020f1c293643505d6a7784919eabb8c5d2dfecf90613202d3a4754616e7b8895a2afbcc9d6e3f0fd0a1724313e4b5865727f8c99a6b3c0cddae7f4010e1b2835424f5c697683909daab7c4d1deebf805121f2c394653606d7a8794a1aebbc8d5e2effc091623303d4a5764717e8b98a5b2bfccd9e6f3000d1a27345e6b7885929facb9c6d3e0edfa0714212e3b4855626f7c8996a3b0bdcad7e4f1fe0b1825323f4c596673808d9aa7b4c1cedbe8f5020f1c293643505d6a7784919eabb8c5d2dfecf90613202d3a4754616e7b8895a2afbcc9d6e3f0fd0a1724313e4b5865727f8c99a6b3c0cddae7f4010e1b2835424f5c697683909daab7c4d1deebf805121f2c394653606d7a8794a1aebbc8d5e2effc091623303d4a5764717e8b98a5b2bfccd9e6f3000d1a2734414e5b6875828f9ca9b6c3d0ddeaf704111e2b3845525f6c798693a0adbac7d4e1eefb0815222f3c495663707d8a97a4b1becbd8e5f2ff0c192633404d5a6774818e9ba8b5c2cfdce9f603101d2a3744518a0cf81009c271e9ef75cf4e51e2fca359babb4d8cedad4e094b9b640961eea8b35a8cbfcb4a00de2386b49dd347430b02cf578111bffeda313e292cdb3b0f21f8609360116313e883e2237f5b7fce1feabc9448b1e9dae70f19bd7b121d7089881daf7f2244a8f2c1cc4b29b4b741abce812af9392247069e1d7b37dcdcc30325dca3f51c61fd678206e4af8211bb99172871f3b7601830d047822fdf634de258d096bc56bd67aa6e7cb857bda593fb83a82cbb80f99eca56d5239a052b0542b03d91a671432b3f573d124fd76d77981d1ed67894c3b241ff92d2621ac62e6298f6bfa4212c567ff9f67648e22e540a0c38764c414ab37acab05a98e0a6020c60ac133224c80668333be2382248daa18a1ef67e4450fa706df9ce1fa45e239685acdf8e2132b68d128bbd54e0ec31894b902dc91ac34539f4805aaba7d6d50db6590757491675b498101be032fe6b5b03cfda3cb4b3fe84d28a1974613aae627ad28373d6121968b4eb915c21688ff95ebbb7c87e6afd80c1866d8a6be270f2';
const COLD_VALIDATOR_PUBLIC_KEY: Hex =
  '0x893b80ecef5c1e93258fa6df7c113cbb23b99ae4e54b987c1dde340d470a071d73e390aec7e794d73afbb02edbbb2a5a';
const COLD_CONTEXT: Context = {
  ...DOMAINS.hoodi,
  ownerAddress: OWNER,
  ownerNonce: 7,
  validatorPublicKey: COLD_VALIDATOR_PUBLIC_KEY,
  operatorIds: [...COLD_IDS],
};

const coldLegacy = track(
  new KeySharesItem().validateSingleShares(legacyItem.payload.sharesData, {
    ownerAddress: legacyItem.data.ownerAddress,
    ownerNonce: legacyItem.data.ownerNonce,
    publicKey: legacyItem.data.publicKey,
  }),
);
const coldPop = loadedPop
  ? track(loadedPop.verifySharePoP(COLD_SHARES_DATA, COLD_CONTEXT))
  : undefined;

// ---------------------------------------------------------------------------
// Verifier cold start (runs first; releases the gate in every outcome).
// ---------------------------------------------------------------------------

describe('verifier cold start', () => {
  it('verifier awaits one shared BLS initialization for cold reads and verification', async () => {
    try {
      expect(coldAtLoad).toBe(true);
      await sleep(50);
      expect(typeof blsObject.deserializeHexStrToPublicKey).not.toBe(
        'function',
      );
      expect(coldLegacy.settled, String(coldLegacy.error)).toBe(false);
      expect(coldPop, String(popLoadError)).toBeDefined();
      expect(coldPop?.settled, String(coldPop?.error)).toBe(false);
    } finally {
      await blsReady();
      await coldLegacy.done;
      await coldPop?.done;
    }
    expect(coldLegacy.error).toBeUndefined();
    expect(coldPop?.error).toBeUndefined();
    expect(
      (coldPop?.value as { steps: readonly string[] } | undefined)?.steps,
    ).toEqual(STEPS);
    expect(initCalls).toBe(1);

    const rebuilt = buildFixture({ operatorIds: COLD_IDS, label: 'cp1/cold' });
    expect(hex(rebuilt.sharesData)).toBe(COLD_SHARES_DATA);
    expect(rebuilt.context.validatorPublicKey).toBe(COLD_VALIDATOR_PUBLIC_KEY);
  });
});

// ---------------------------------------------------------------------------
// Layout.
// ---------------------------------------------------------------------------

/** The base implementation's algorithm, kept here as a control. */
const baseAlgorithm = (bytes: string, operatorCount: number) => {
  const sharesPt = bytes.slice(2 + 192);
  const pkBytes = toBytes(`0x${sharesPt.substring(0, operatorCount * 96)}`);
  const split = (arr: Uint8Array) => {
    const width = Math.floor(arr.length / operatorCount);
    return Array.from({ length: operatorCount }, (_, i) =>
      arr.slice(i * width, (i + 1) * width),
    );
  };
  const eBytes = toBytes(`0x${bytes.substring(operatorCount * 96)}`);
  return {
    sharesPublicKeys: split(pkBytes).map((b) => hex(b)),
    encryptedKeys: split(eBytes).map((b) => base64(b)),
  };
};

const patternedParts = (n: number, layout: 'legacy' | 'pop'): Parts => ({
  signature: patterned(SIG, 1000),
  sharePublicKeys: Array.from({ length: n }, (_, i) => patterned(PK, 100 + i)),
  encryptedKeys: Array.from({ length: n }, (_, i) => patterned(ENC, 200 + i)),
  proofs:
    layout === 'pop'
      ? Array.from({ length: n }, (_, i) => patterned(SIG, 300 + i))
      : [],
});

describe('layout', () => {
  beforeAll(blsReady);

  it('layout lengths: PoP 96 + 400n and legacy 96 + 304n for 4, 7, 10 and 13 operators', () => {
    for (const n of COUNTS) {
      expect(pop().popSharesLength(n)).toBe(POP_LENGTHS[n]);
      expect(pop().legacySharesLength(n)).toBe(LEGACY_LENGTHS[n]);
      expect(POP_LENGTHS[n]).toBe(96 + 400 * n);
      expect(LEGACY_LENGTHS[n]).toBe(96 + 304 * n);
      for (const m of COUNTS) {
        expect(POP_LENGTHS[n]).not.toBe(LEGACY_LENGTHS[m]);
      }
    }
  });

  it('layout parses independently patterned slots at fixed offsets for both layouts and every supported count', () => {
    let cases = 0;
    for (const n of COUNTS) {
      for (const layout of ['legacy', 'pop'] as const) {
        const parts = patternedParts(n, layout);
        const bytes = assemble(parts);
        expect(bytes.length).toBe(
          layout === 'pop' ? POP_LENGTHS[n] : LEGACY_LENGTHS[n],
        );
        const expected = {
          sharesPublicKeys: parts.sharePublicKeys.map((b) => hex(b)),
          encryptedKeys: parts.encryptedKeys.map((b) => base64(b)),
        };

        // Facade: same return types as before (0x hex keys, base64 ciphertexts).
        const facade = new KeySharesItem().buildSharesFromBytes(hex(bytes), n);
        expect(facade).toEqual(expected);
        for (const ciphertext of facade.encryptedKeys) {
          expect(Buffer.from(ciphertext, 'base64')).toHaveLength(ENC);
        }

        // Control: the base algorithm gets the ciphertext slots wrong here.
        expect(baseAlgorithm(hex(bytes), n).encryptedKeys).not.toEqual(
          expected.encryptedKeys,
        );

        // Private codec.
        const parsed = pop().parseSharesData(bytes, n);
        expect(parsed.layout).toBe(layout);
        expect(parsed.signature).toEqual(parts.signature);
        expect(parsed.sharePublicKeys).toEqual(parts.sharePublicKeys);
        expect(parsed.encryptedKeys).toEqual(parts.encryptedKeys);
        expect(parsed.proofs).toEqual(parts.proofs);
        cases += 1;
      }
    }
    expect(cases).toBe(8);
  });

  it('layout rejects truncated, trailing-byte, malformed-hex and invalid-count inputs', () => {
    const facade = new KeySharesItem();
    for (const n of COUNTS) {
      for (const layout of ['legacy', 'pop'] as const) {
        const bytes = assemble(patternedParts(n, layout));
        const variants = [
          bytes.slice(0, -1),
          concat(bytes, Uint8Array.of(0)),
          bytes.slice(0, -SIG),
          concat(bytes, new Uint8Array(SIG)),
          concat(bytes, new Uint8Array(400)),
          bytes.slice(SIG),
        ];
        for (const variant of variants) {
          expect(() => facade.buildSharesFromBytes(hex(variant), n)).toThrow();
          expect(() => pop().parseSharesData(variant, n)).toThrow();
        }
        const text = hex(bytes);
        for (const malformed of [
          `${text}0`,
          `${text.slice(0, -2)}zz`,
          `${text.slice(0, -2)} 0`,
          text.slice(2),
          `0X${text.slice(2)}`,
          '',
        ]) {
          expect(() => facade.buildSharesFromBytes(malformed, n)).toThrow();
        }
        for (const badCount of [0, -1, 1.5, Number.NaN, Infinity]) {
          expect(() => facade.buildSharesFromBytes(text, badCount)).toThrow();
          expect(() => pop().parseSharesData(bytes, badCount)).toThrow();
        }
        expect(() => pop().parseSharesData(bytes, 2 ** 53)).toThrow();
        const other = COUNTS.filter((m) => m !== n);
        for (const m of other) {
          expect(() => facade.buildSharesFromBytes(text, m)).toThrow();
          expect(() => pop().parseSharesData(bytes, m)).toThrow();
        }
      }
    }
  });

  it(`layout seeded sweep over lengths and hex inputs (seed 0x${SEED.toString(16)})`, () => {
    const rand = prng(SEED);
    const facade = new KeySharesItem();
    const counts: Record<string, number> = {};
    const bump = (key: string) => {
      counts[key] = (counts[key] ?? 0) + 1;
    };
    const deltas = [
      0, 0, 0, -1, 1, -2, 2, -48, 48, -96, 96, -256, 256, -304, 304, -400, 400,
    ];
    for (let iteration = 0; iteration < 480; iteration += 1) {
      const n = COUNTS[Math.floor(rand() * COUNTS.length)];
      const layout = rand() < 0.5 ? 'legacy' : 'pop';
      const nominal = layout === 'pop' ? POP_LENGTHS[n] : LEGACY_LENGTHS[n];
      const delta =
        rand() < 0.2
          ? Math.floor(rand() * 801) - 400
          : deltas[Math.floor(rand() * deltas.length)];
      const length = nominal + delta;
      const bytes = Uint8Array.from({ length }, () => Math.floor(rand() * 256));
      let text: string = hex(bytes);
      const corrupt = rand() < 0.15;
      if (corrupt) {
        const at = 2 + Math.floor(rand() * (text.length - 2));
        const bad = ['g', 'z', 'G', ' ', 'x', '-'][Math.floor(rand() * 6)];
        text = `${text.slice(0, at)}${bad}${text.slice(at + 1)}`;
      }
      const isLegacy = length === 96 + 304 * n;
      const isPoP = length === 96 + 400 * n;
      const accept = !corrupt && (isLegacy || isPoP);
      if (corrupt) {
        bump('hex/corrupt');
        expect(() => facade.buildSharesFromBytes(text, n)).toThrow();
        continue;
      }
      bump(`${layout}/${n}/${accept ? 'accept' : 'reject'}`);
      if (!accept) {
        expect(() => facade.buildSharesFromBytes(text, n)).toThrow();
        expect(() => pop().parseSharesData(bytes, n)).toThrow();
        continue;
      }
      const encOffset = SIG + PK * n;
      const expected = {
        sharesPublicKeys: Array.from({ length: n }, (_, i) =>
          hex(bytes.slice(SIG + PK * i, SIG + PK * (i + 1))),
        ),
        encryptedKeys: Array.from({ length: n }, (_, i) =>
          base64(bytes.slice(encOffset + ENC * i, encOffset + ENC * (i + 1))),
        ),
      };
      expect(facade.buildSharesFromBytes(text, n)).toEqual(expected);
      const parsed = pop().parseSharesData(bytes, n);
      expect(parsed.layout).toBe(isPoP ? 'pop' : 'legacy');
      const proofOffset = encOffset + ENC * n;
      expect(parsed.proofs).toEqual(
        isPoP
          ? Array.from({ length: n }, (_, i) =>
              bytes.slice(proofOffset + SIG * i, proofOffset + SIG * (i + 1)),
            )
          : [],
      );
    }
    console.log(`layout sweep coverage ${JSON.stringify(counts)}`);
    for (const n of COUNTS) {
      for (const layout of ['legacy', 'pop']) {
        expect(counts[`${layout}/${n}/accept`] ?? 0).toBeGreaterThan(0);
        expect(counts[`${layout}/${n}/reject`] ?? 0).toBeGreaterThan(0);
      }
    }
    expect(counts['hex/corrupt'] ?? 0).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Message and nonce.
// ---------------------------------------------------------------------------

type KatVector = (typeof kat.vectors)[number];
const katRegistration = (
  v: KatVector,
  nonce: number | bigint = v.earlier_validator_added_events,
) =>
  pop().normalizeRegistration({
    chainId: v.chain_id,
    contractAddress: v.contract,
    ownerAddress: v.owner,
    ownerNonce: nonce,
    validatorPublicKey: `0x${v.validator_public_key}`,
  });
const katPreimage = (
  v: KatVector,
  operatorId: number | bigint = v.operator_id,
) =>
  pop().buildSharePoPPreimage(
    katRegistration(v),
    unhex(v.share_public_key),
    pop().toOperatorId(operatorId),
    unhex(v.encrypted_key),
  );
const katReference = (v: KatVector): ReferenceRegistration => ({
  chainId: BigInt(v.chain_id),
  contractAddress: v.contract,
  ownerAddress: v.owner,
  nonce16: v.nonce,
  validatorPublicKey: unhex(v.validator_public_key),
});

describe('message', () => {
  beforeAll(blsReady);

  it('message preimage, digest and signature equal all six node vectors', () => {
    expect(kat.ciphersuite).toBe('BLS_SIG_BLS12381G2_XMD:SHA-256_SSWU_RO_POP_');
    expect(kat.vectors.map((v) => v.name)).toEqual([
      'basic',
      'nonce_max',
      'nonce_wrapped',
      'mainnet',
      'hoodi',
      'large_operator_id',
    ]);
    for (const v of kat.vectors) {
      // The independent helper used to build payloads in this file agrees too.
      expect(
        hex(
          referencePreimage(
            katReference(v),
            unhex(v.share_public_key),
            BigInt(v.operator_id),
            unhex(v.encrypted_key),
          ),
        ),
      ).toBe(`0x${v.preimage}`);

      const preimage = katPreimage(v);
      expect(preimage).toHaveLength(202);
      expect(hex(preimage)).toBe(`0x${v.preimage}`);
      const digest = pop().sharePoPMessage(
        katRegistration(v),
        unhex(v.share_public_key),
        pop().toOperatorId(v.operator_id),
        unhex(v.encrypted_key),
      );
      expect(hex(digest)).toBe(`0x${v.digest}`);

      const shareSecret = new bls.SecretKey();
      shareSecret.deserialize(unhex(v.share_secret_key));
      expect(hex(shareSecret.getPublicKey().serialize())).toBe(
        `0x${v.share_public_key}`,
      );
      expect(hex(shareSecret.sign(digest).serialize())).toBe(
        `0x${v.signature}`,
      );
      const signature = new bls.Signature();
      signature.deserialize(unhex(v.signature));
      expect(shareSecret.getPublicKey().verify(signature, digest)).toBe(true);
    }
  });

  it('message keeps the operator ID above 2^32 lossless and rejects unsafe JS numbers', () => {
    const v = kat.vectors.find((x) => x.name === 'large_operator_id')!;
    expect(v.operator_id).toBe(1099511627779);
    expect(Number.isSafeInteger(v.operator_id)).toBe(true);
    expect(pop().toOperatorId(v.operator_id)).toBe(1099511627779n);
    expect(hex(katPreimage(v, 1099511627779n))).toBe(`0x${v.preimage}`);
    expect(hex(katPreimage(v).slice(162, 170))).toBe(
      hex(u64be(1099511627779n)),
    );

    // Control: 32-bit truncation changes the message.
    expect(v.operator_id >>> 0).toBe(3);
    expect(hex(katPreimage(v, v.operator_id >>> 0))).not.toBe(
      `0x${v.preimage}`,
    );

    expect(pop().toOperatorId(Number.MAX_SAFE_INTEGER)).toBe(9007199254740991n);
    expect(pop().toOperatorId(2n ** 64n - 1n)).toBe(18446744073709551615n);
    for (const bad of [
      2 ** 53,
      2 ** 53 + 2,
      // eslint-disable-next-line @typescript-eslint/no-loss-of-precision
      9007199254740993,
      2n ** 64n,
      0,
      0n,
      -1,
      -1n,
      1.5,
      Number.NaN,
    ]) {
      expect(() => pop().toOperatorId(bad as number | bigint)).toThrow();
    }
  });

  it('message controls: little-endian packing, ciphertext-text hashing and every bound field change the digest', () => {
    const v = kat.vectors.find((x) => x.name === 'basic')!;
    const digest = unhex(v.digest);
    const sharePublicKey = new bls.PublicKey();
    sharePublicKey.deserialize(unhex(v.share_public_key));
    const signature = new bls.Signature();
    signature.deserialize(unhex(v.signature));
    expect(sharePublicKey.verify(signature, digest)).toBe(true);

    const le64 = (x: bigint) => {
      const out = new Uint8Array(8);
      new DataView(out.buffer).setBigUint64(0, x, true);
      return out;
    };
    const le16 = (x: number) => Uint8Array.of(x & 0xff, x >> 8);
    const littleEndian = concat(
      new TextEncoder().encode('SSV_SHARE_POP_V1'),
      le64(BigInt(v.chain_id)),
      unhex(v.contract),
      unhex(v.owner),
      le16(v.nonce),
      unhex(v.validator_public_key),
      unhex(v.share_public_key),
      le64(BigInt(v.operator_id)),
      keccak(unhex(v.encrypted_key)),
    );
    const enc = unhex(v.encrypted_key);
    const textHashed = (text: string) =>
      concat(
        unhex(v.preimage).slice(0, 170),
        keccak(new TextEncoder().encode(text)),
      );
    const controls = {
      'little-endian packing': littleEndian,
      'base64 ciphertext text hashed': textHashed(base64(enc)),
      'hex ciphertext text hashed': textHashed(hex(enc)),
    };
    for (const [name, preimage] of Object.entries(controls)) {
      expect(preimage, name).toHaveLength(202);
      expect(hex(keccak(preimage)), name).not.toBe(`0x${v.digest}`);
      expect(sharePublicKey.verify(signature, keccak(preimage)), name).toBe(
        false,
      );
    }

    const reg = katRegistration(v);
    const share = unhex(v.share_public_key);
    const id = pop().toOperatorId(v.operator_id);
    const changed = {
      nonce: pop().sharePoPMessage(katRegistration(v, 8), share, id, enc),
      chainId: pop().sharePoPMessage(
        { ...reg, chainId: reg.chainId + 1n },
        share,
        id,
        enc,
      ),
      operatorId: pop().sharePoPMessage(reg, share, id + 1n, enc),
      ciphertext: pop().sharePoPMessage(
        reg,
        share,
        id,
        Uint8Array.from(enc, (b, i) => (i === 255 ? b ^ 1 : b)),
      ),
      sharePublicKey: pop().sharePoPMessage(
        reg,
        unhex(kat.vectors[1].share_public_key),
        id,
        enc,
      ),
      validatorPublicKey: pop().sharePoPMessage(
        {
          ...reg,
          validatorPublicKey: unhex(kat.vectors[1].validator_public_key),
        },
        share,
        id,
        enc,
      ),
      owner: pop().sharePoPMessage(
        pop().normalizeRegistration({
          chainId: v.chain_id,
          contractAddress: v.contract,
          ownerAddress: '0x0000000000000000000000000000000000000001',
          ownerNonce: v.nonce,
          validatorPublicKey: `0x${v.validator_public_key}`,
        }),
        share,
        id,
        enc,
      ),
      contract: pop().sharePoPMessage(
        pop().normalizeRegistration({
          chainId: v.chain_id,
          contractAddress: DOMAINS.hoodi.contractAddress,
          ownerAddress: v.owner,
          ownerNonce: v.nonce,
          validatorPublicKey: `0x${v.validator_public_key}`,
        }),
        share,
        id,
        enc,
      ),
    };
    for (const [field, d] of Object.entries(changed)) {
      expect(hex(d), field).not.toBe(`0x${v.digest}`);
    }
  });
});

describe('nonce', () => {
  beforeAll(blsReady);

  it('nonce wraps modulo 65,536 and is unchanged below the wrap', () => {
    const cases: Array<[number | bigint, number]> = [
      [0, 0],
      [7, 7],
      [65535, 65535],
      [65536, 0],
      [65537, 1],
      [131071, 65535],
      [2n ** 40n + 5n, 5],
    ];
    for (const [logical, wrapped] of cases) {
      expect(pop().wrapOwnerNonce(logical)).toBe(wrapped);
      expect(pop().registrationSignatureData(OWNER, logical)).toBe(
        `${getAddress(OWNER)}:${wrapped}`,
      );
    }
    // Below the wrap the σ message is the base format, byte for byte.
    for (const logical of [0, 1, 65535]) {
      expect(pop().registrationSignatureData(OWNER, logical)).toBe(
        `${getAddress(OWNER)}:${logical}`,
      );
    }
    for (const bad of [-1, 1.5, 2 ** 53 + 2, Number.NaN]) {
      expect(() => pop().wrapOwnerNonce(bad)).toThrow();
    }
    const wrapped = kat.vectors.find((x) => x.name === 'nonce_wrapped')!;
    expect(wrapped.earlier_validator_added_events).toBe(65537);
    expect(hex(katPreimage(wrapped).slice(64, 66))).toBe('0x0001');
    expect(hex(katPreimage(wrapped))).toBe(`0x${wrapped.preimage}`);
  });

  it('nonce registration signature parity at 0, 65,535 and 65,537 through validateSingleShares', async () => {
    const v = kat.vectors.find((x) => x.name === 'basic')!;
    const validatorSecret = new bls.SecretKey();
    validatorSecret.deserialize(unhex(v.validator_secret_key));
    const publicKey = `0x${v.validator_public_key}`;
    const rest = legacyItem.payload.sharesData.slice(2 + 192);
    const payloadSignedOver = (text: string) =>
      `${hex(validatorSecret.sign(keccak(toBytes(text))).serialize())}${rest}`;
    const item = new KeySharesItem();
    const owner = getAddress(OWNER);

    for (const nonce of [0, 65535]) {
      // Base format `${EIP-55 owner}:${nonce}`.
      await expect(
        item.validateSingleShares(payloadSignedOver(`${owner}:${nonce}`), {
          ownerAddress: OWNER,
          ownerNonce: nonce,
          publicKey,
        }),
      ).resolves.toBeUndefined();
    }
    await expect(
      item.validateSingleShares(payloadSignedOver(`${owner}:1`), {
        ownerAddress: OWNER,
        ownerNonce: 65537,
        publicKey,
      }),
    ).resolves.toBeUndefined();
    // Control: an unwrapped σ is rejected.
    await expect(
      item.validateSingleShares(payloadSignedOver(`${owner}:65537`), {
        ownerAddress: OWNER,
        ownerNonce: 65537,
        publicKey,
      }),
    ).rejects.toThrow();
    // Control: an unsafe JS nonce is rejected as a format error, not rounded.
    await expect(
      item.validateSingleShares(payloadSignedOver(`${owner}:2`), {
        ownerAddress: OWNER,
        ownerNonce: 2 ** 53 + 2,
        publicKey,
      }),
    ).rejects.toBeInstanceOf(OwnerNonceFormatError);
    // The legacy fixture still validates as before (nonce 1).
    await expect(
      item.validateSingleShares(legacyItem.payload.sharesData, {
        ownerAddress: legacyItem.data.ownerAddress,
        ownerNonce: legacyItem.data.ownerNonce,
        publicKey: legacyItem.data.publicKey,
      }),
    ).resolves.toBeUndefined();
  });

  it('nonce PoP verification wraps the nonce for σ and proofs', async () => {
    const f = buildFixture({ operatorIds: [1, 2, 3, 4], ownerNonce: 65537 });
    expect(f.registration.nonce16).toBe(1);
    await expectAccepted(f.sharesData, f.context);
    await expectAccepted(f.sharesData, { ...f.context, ownerNonce: 1 });
    await expectAccepted(f.sharesData, { ...f.context, ownerNonce: 131073n });
    await expectRejected(
      f.sharesData,
      { ...f.context, ownerNonce: 65538 },
      { step: 'signature' },
    );
    // Control: σ over the unwrapped nonce.
    const unwrapped = withParts(f, (p) => {
      p.signature = f.coefficients[0]
        .sign(keccak(toBytes(`${getAddress(OWNER)}:65537`)))
        .serialize();
    });
    await expectRejected(unwrapped, f.context, { step: 'signature' });
  });
});

// ---------------------------------------------------------------------------
// Ordered verifier.
// ---------------------------------------------------------------------------

const G1_BAD = [
  'non_subgroup_g1',
  'g1_x_plus_p',
  'g1_infinity_nonzero_x',
  'g1_infinity_sign_bit',
  'g1_uncompressed_flag_cleared',
  'g1_last_bit_flip_off_curve',
  'g1_last_bit_flip_on_curve_non_subgroup',
] as const;
const G2_BAD = [
  'non_subgroup_g2',
  'g2_x_im_plus_p',
  'g2_x_re_plus_p',
  'g2_infinity_nonzero_x',
  'g2_infinity_sign_bit',
] as const;
const encoding = (name: keyof typeof kat.encodings) =>
  unhex(kat.encodings[name].encoding);

describe('verifier', () => {
  beforeAll(blsReady);

  it('verifier accepts valid payloads for every supported count as hex and bytes, running every stage', async () => {
    for (const n of COUNTS) {
      const ids = Array.from({ length: n }, (_, i) =>
        i === n - 1 ? 1099511627779 + i : 10 * (i + 1),
      );
      const f = buildFixture({ operatorIds: ids });
      const input = f.sharesData.slice();

      const verifySpy = vi.spyOn(bls.PublicKey.prototype, 'verify');
      const recoverSpy = vi.spyOn(bls.PublicKey.prototype, 'recover');
      const g1Order = vi.spyOn(bls.PublicKey.prototype, 'isValidOrder');
      const g2Order = vi.spyOn(bls.Signature.prototype, 'isValidOrder');
      try {
        const result = await expectAccepted(input, f.context);
        expect(result.operatorIds).toEqual(ids.map((id) => BigInt(id)));
        // σ plus one proof per share; base plus each later share recovered;
        // every key and every signature order-checked.
        expect(verifySpy.mock.calls.length).toBeGreaterThanOrEqual(n + 1);
        expect(recoverSpy.mock.calls.length).toBeGreaterThanOrEqual(
          1 + n - (quorumOf(n) - 1),
        );
        expect(g1Order.mock.calls.length).toBeGreaterThanOrEqual(n + 1);
        expect(g2Order.mock.calls.length).toBeGreaterThanOrEqual(n + 1);
      } finally {
        verifySpy.mockRestore();
        recoverSpy.mockRestore();
        g1Order.mockRestore();
        g2Order.mockRestore();
      }
      await expectAccepted(hex(f.sharesData), f.context);
      expect(input).toEqual(f.sharesData);
    }
  });

  it('verifier rejects the 13 node encoding fixtures and the identity at the encoding step in every slot', async () => {
    expect(Object.keys(kat.encodings).sort()).toEqual(
      [...G1_BAD, ...G2_BAD, 'g1_sign_bit_flipped'].sort(),
    );
    const ids = [11, 22, 33, 44];
    const f = buildFixture({ operatorIds: ids });
    const g1 = [
      ...G1_BAD.map((name) => [name, encoding(name)] as const),
      ['identity', identityG1] as const,
    ];
    const g2 = [
      ...G2_BAD.map((name) => [name, encoding(name)] as const),
      ['identity', identityG2] as const,
    ];
    let rejected = 0;
    for (const [name, bad] of g1) {
      expect(bad, name).toHaveLength(PK);
      await expectRejected(
        f.sharesData,
        { ...f.context, validatorPublicKey: hex(bad) },
        { step: 'encoding' },
      );
      await expectRejected(
        withParts(f, (p) => {
          p.sharePublicKeys[1] = bad;
        }),
        f.context,
        { step: 'encoding', operatorId: 22 },
      );
      rejected += 2;
    }
    for (const [name, bad] of g2) {
      expect(bad, name).toHaveLength(SIG);
      await expectRejected(
        withParts(f, (p) => {
          p.signature = bad;
        }),
        f.context,
        { step: 'encoding' },
      );
      await expectRejected(
        withParts(f, (p) => {
          p.proofs[3] = bad;
        }),
        f.context,
        { step: 'encoding', operatorId: 44 },
      );
      rejected += 2;
    }
    expect(rejected).toBe(2 * (G1_BAD.length + 1) + 2 * (G2_BAD.length + 1));

    // Uncompressed flag cleared on a valid proof.
    await expectRejected(
      withParts(f, (p) => {
        p.proofs[1][0] &= 0x7f;
      }),
      f.context,
      { step: 'encoding', operatorId: 22 },
    );

    // Short elements, through the stage function (a short element changes the
    // total length, so the full verifier would stop at the length step).
    const parsed = pop().parseSharesData(f.sharesData, 4);
    const shortKey = {
      ...parsed,
      sharePublicKeys: parsed.sharePublicKeys.map((k, i) =>
        i === 2 ? k.slice(0, PK - 1) : k,
      ),
    };
    expect(() =>
      pop().checkEncodings(
        unhex(f.context.validatorPublicKey),
        shortKey,
        f.ids,
      ),
    ).toThrow(pop().SharePoPVerificationError);
    const shortProof = {
      ...parsed,
      proofs: parsed.proofs.map((k, i) => (i === 0 ? k.slice(0, SIG - 1) : k)),
    };
    expect(() =>
      pop().checkEncodings(
        unhex(f.context.validatorPublicKey),
        shortProof,
        f.ids,
      ),
    ).toThrow(pop().SharePoPVerificationError);
    expect(() =>
      pop().checkEncodings(
        unhex(f.context.validatorPublicKey).slice(0, PK - 1),
        parsed,
        f.ids,
      ),
    ).toThrow(pop().SharePoPVerificationError);

    // Positive controls: canonical forms of the x + p cases pass the encoding
    // stage, and the unchanged fixture still verifies.
    expect(() =>
      pop().checkEncodings(
        unhex(kat.encodings.g1_x_plus_p.canonical),
        parsed,
        f.ids,
      ),
    ).not.toThrow();
    for (const name of ['g2_x_im_plus_p', 'g2_x_re_plus_p'] as const) {
      expect(() =>
        pop().checkEncodings(
          unhex(f.context.validatorPublicKey),
          { ...parsed, signature: unhex(kat.encodings[name].canonical) },
          f.ids,
        ),
      ).not.toThrow();
    }
    await expectAccepted(f.sharesData, f.context);
  });

  it('verifier still rejects non-subgroup points when the library skips its own order check', async () => {
    const f = buildFixture({ operatorIds: [11, 22, 33, 44] });
    bls.verifyPublicKeyOrder(false);
    bls.verifySignatureOrder(false);
    try {
      const g1 = new bls.PublicKey();
      g1.deserialize(encoding('non_subgroup_g1'));
      expect(g1.isValidOrder()).toBeFalsy();
      await expectRejected(
        f.sharesData,
        { ...f.context, validatorPublicKey: hex(encoding('non_subgroup_g1')) },
        { step: 'encoding' },
      );
      await expectRejected(
        withParts(f, (p) => {
          p.sharePublicKeys[0] = encoding('non_subgroup_g1');
        }),
        f.context,
        { step: 'encoding', operatorId: 11 },
      );
      await expectRejected(
        withParts(f, (p) => {
          p.proofs[2] = encoding('non_subgroup_g2');
        }),
        f.context,
        { step: 'encoding', operatorId: 33 },
      );
      await expectAccepted(f.sharesData, f.context);
    } finally {
      bls.verifyPublicKeyOrder(true);
      bls.verifySignatureOrder(true);
    }
  });

  it('verifier: sign-bit-flipped keys pass encoding and fail at the next stage that binds them', async () => {
    const e = kat.encodings.g1_sign_bit_flipped;
    const canonical = new bls.PublicKey();
    canonical.deserialize(unhex(e.canonical));
    const flipped = new bls.PublicKey();
    flipped.deserialize(unhex(e.encoding));
    canonical.add(flipped);
    expect(canonical.isZero()).toBe(true);

    const f = buildFixture({ operatorIds: [11, 22, 33, 44] });
    const negate = (b: Uint8Array) =>
      Uint8Array.from(b, (x, i) => (i === 0 ? x ^ 0x20 : x));
    const negatedShare = withParts(f, (p) => {
      p.sharePublicKeys[1] = negate(p.sharePublicKeys[1]);
    });
    // Share 1 is in the base (first quorum - 1 = 2 shares), so the node's
    // ValidateSharePublicKeys reports the first later share it checks: index 2.
    await expectRejected(negatedShare, f.context, {
      step: 'reconstruction',
      operatorId: 33,
    });
    // Stage level, as in the node: encodings pass and the proof of that share fails.
    const parsed = pop().parseSharesData(negatedShare, 4);
    expect(() =>
      pop().checkEncodings(unhex(f.context.validatorPublicKey), parsed, f.ids),
    ).not.toThrow();
    const reg = pop().normalizeRegistration(f.context);
    let stageError: unknown;
    try {
      pop().verifyProofs(reg, f.ids, parsed);
    } catch (error) {
      stageError = error;
    }
    expect(stageError).toBeInstanceOf(pop().SharePoPVerificationError);
    expect((stageError as { failedStep: string }).failedStep).toBe('proof');
    expect((stageError as { operatorId: bigint }).operatorId).toBe(22n);

    await expectRejected(
      f.sharesData,
      {
        ...f.context,
        validatorPublicKey: hex(negate(unhex(f.context.validatorPublicKey))),
      },
      { step: 'signature' },
    );
    await expectAccepted(f.sharesData, f.context);
  });

  it('verifier rejects the three wrong-ciphersuite signatures at the proof step', async () => {
    const v = kat.vectors.find((x) => x.name === kat.wrong_ciphersuite.base)!;
    const reg = katRegistration(v);
    const ref = katReference(v);
    const ids = [
      v.operator_id + 1,
      v.operator_id + 2,
      v.operator_id,
      v.operator_id + 3,
    ].map(BigInt);
    const validatorSecret = new bls.SecretKey();
    validatorSecret.deserialize(unhex(v.validator_secret_key));
    const parts: Parts = {
      signature: validatorSecret
        .sign(keccak(toBytes('sigma is not under test')))
        .serialize(),
      sharePublicKeys: [],
      encryptedKeys: [],
      proofs: [],
    };
    ids.forEach((id, i) => {
      if (i === 2) {
        parts.sharePublicKeys.push(unhex(v.share_public_key));
        parts.encryptedKeys.push(unhex(v.encrypted_key));
        parts.proofs.push(unhex(v.signature));
        return;
      }
      const sk = secretFrom(`cp1/kat/${i}`);
      const pk = sk.getPublicKey().serialize();
      const enc = patterned(ENC, i);
      parts.sharePublicKeys.push(pk);
      parts.encryptedKeys.push(enc);
      parts.proofs.push(
        sk.sign(keccak(referencePreimage(ref, pk, id, enc))).serialize(),
      );
    });
    const parsed = pop().parseSharesData(assemble(parts), 4);
    pop().checkEncodings(reg.validatorPublicKey, parsed, ids);
    pop().verifyProofs(reg, ids, parsed);

    const sha3 = createHash('sha3-256').update(unhex(v.preimage)).digest();
    expect(hex(sha3)).toBe(`0x${kat.wrong_ciphersuite.sha3_digest}`);
    const wrong = {
      basic_ciphersuite_signature:
        kat.wrong_ciphersuite.basic_ciphersuite_signature,
      sha3_digest_signature: kat.wrong_ciphersuite.sha3_digest_signature,
      unhashed_preimage_signature:
        kat.wrong_ciphersuite.unhashed_preimage_signature,
    };
    for (const [name, signature] of Object.entries(wrong)) {
      expect(signature, name).not.toBe(v.signature);
      const bad = {
        ...parsed,
        proofs: parsed.proofs.map((p, i) => (i === 2 ? unhex(signature) : p)),
      };
      pop().checkEncodings(reg.validatorPublicKey, bad, ids);
      let error: unknown;
      try {
        pop().verifyProofs(reg, ids, bad);
      } catch (e) {
        error = e;
      }
      expect(error, name).toBeInstanceOf(pop().SharePoPVerificationError);
      expect((error as { failedStep: string }).failedStep).toBe('proof');
      expect((error as { operatorId: bigint }).operatorId).toBe(
        BigInt(v.operator_id),
      );
    }

    // The same mistakes in a full payload: SHA3 digest or raw preimage signed
    // by the right share key.
    const f = buildFixture({ operatorIds: [11, 22, 33, 44] });
    const pre = referencePreimage(
      f.registration,
      f.parts.sharePublicKeys[2],
      33n,
      f.parts.encryptedKeys[2],
    );
    for (const message of [createHash('sha3-256').update(pre).digest(), pre]) {
      await expectRejected(
        withParts(f, (p) => {
          p.proofs[2] = f.shareSecrets[2]
            .sign(Uint8Array.from(message))
            .serialize();
        }),
        f.context,
        { step: 'proof', operatorId: 33 },
      );
    }
    await expectAccepted(f.sharesData, f.context);
  });

  it('verifier stage order: one failed check on an otherwise valid payload rejects at that stage', async () => {
    for (const n of [4, 7] as const) {
      const ids = Array.from({ length: n }, (_, i) => 100 + i);
      const f = buildFixture({ operatorIds: ids });
      const base = quorumOf(n) - 1;
      const last = n - 1;

      const lengthError = await expectRejected(
        concat(f.sharesData, Uint8Array.of(0)),
        f.context,
        { step: 'length' },
      );
      expect(lengthError.expectedLength).toBe(POP_LENGTHS[n]);
      expect(lengthError.actualLength).toBe(POP_LENGTHS[n] + 1);
      await expectRejected(
        withParts(f, (p) => {
          p.proofs = [];
        }),
        f.context,
        { step: 'length' },
      );
      await expectRejected(
        withParts(f, (p) => {
          p.proofs[2] = identityG2;
        }),
        f.context,
        { step: 'encoding', operatorId: ids[2] },
      );
      await expectRejected(
        withParts(f, (p) => {
          p.signature = f.coefficients[0]
            .sign(sigmaMessage(OWNER, 8))
            .serialize();
        }),
        f.context,
        { step: 'signature' },
      );

      // Exact degree t - 1: degree t - 2 and degree t both fail.
      const low = buildFixture({ operatorIds: ids, degree: quorumOf(n) - 2 });
      await expectRejected(low.sharesData, low.context, {
        step: 'reconstruction',
      });
      const high = buildFixture({ operatorIds: ids, degree: quorumOf(n) });
      await expectRejected(high.sharesData, high.context, {
        step: 'reconstruction',
        operatorId: ids[base],
      });

      // A later share off the polynomial, with a proof valid for its key.
      const off = offPolynomialShare(f, last);
      await expectRejected(
        withParts(f, (p) => {
          p.sharePublicKeys[last] = off.sharePublicKey;
          p.proofs[last] = off.proof;
        }),
        f.context,
        { step: 'reconstruction', operatorId: ids[last] },
      );

      // Proof stage.
      await expectRejected(
        withParts(f, (p) => {
          p.proofs[1] = signProof(f, 1, {
            chainId: f.registration.chainId + 1n,
          });
        }),
        f.context,
        { step: 'proof', operatorId: ids[1] },
      );
      await expectRejected(
        withParts(f, (p) => {
          [p.proofs[0], p.proofs[1]] = [p.proofs[1], p.proofs[0]];
        }),
        f.context,
        { step: 'proof', operatorId: ids[0] },
      );
      await expectRejected(
        withParts(f, (p) => {
          p.encryptedKeys[last][17] ^= 0x01;
        }),
        f.context,
        { step: 'proof', operatorId: ids[last] },
      );

      // Context bound by σ, reconstruction or proofs.
      await expectRejected(
        f.sharesData,
        {
          ...f.context,
          ownerAddress: '0x0000000000000000000000000000000000000001',
        },
        { step: 'signature' },
      );
      await expectRejected(
        f.sharesData,
        { ...f.context, ownerNonce: 8 },
        { step: 'signature' },
      );
      await expectRejected(
        f.sharesData,
        { ...f.context, chainId: f.context.chainId + 1n },
        { step: 'proof', operatorId: ids[0] },
      );
      await expectRejected(
        f.sharesData,
        { ...f.context, contractAddress: DOMAINS.stage.contractAddress },
        { step: 'proof', operatorId: ids[0] },
      );
      const swapped = [...ids];
      [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
      // Both swapped IDs are in the base, so the node's first mismatch is at index
      // quorum - 1.
      await expectRejected(
        f.sharesData,
        { ...f.context, operatorIds: swapped },
        { step: 'reconstruction', operatorId: swapped[base] },
      );

      // Malformed context fails before the payload is read.
      const badContexts = [
        { ...f.context, operatorIds: ids.slice(0, n - 1) },
        { ...f.context, operatorIds: [...ids.slice(0, n - 1), ids[0]] },
        { ...f.context, operatorIds: [0, ...ids.slice(1)] },
        { ...f.context, operatorIds: [2 ** 53 + 2, ...ids.slice(1)] },
        { ...f.context, operatorIds: [2n ** 64n, ...ids.slice(1)] },
        { ...f.context, ownerAddress: '0x1234' },
        { ...f.context, contractAddress: 'not an address' },
        { ...f.context, chainId: 0n },
        { ...f.context, chainId: 2n ** 64n },
        { ...f.context, ownerNonce: -1 },
        { ...f.context, ownerNonce: 2 ** 53 + 2 },
        { ...f.context, validatorPublicKey: 'zz' },
      ];
      for (const context of badContexts) {
        await expectRejected(f.sharesData, context, { step: 'context' });
      }
      await expectRejected('0x12345', f.context, { step: 'length' });
      await expectRejected('not hex', f.context, { step: 'length' });

      // Shifted shares (the message names PK_i for this reason): the keys still
      // reconstruct PK and every proof is valid on the old message.
      const a = randomSecret();
      const shifted = withParts(f, (p) => {
        f.ids.forEach((id, i) => {
          const d = new bls.SecretKey();
          d.share([new bls.SecretKey(), a], blsId(id));
          const key = new bls.PublicKey();
          key.deserialize(f.parts.sharePublicKeys[i]);
          key.add(d.getPublicKey());
          p.sharePublicKeys[i] = key.serialize();
          const m = keccak(
            referencePreimage(
              f.registration,
              f.parts.sharePublicKeys[i],
              id,
              f.parts.encryptedKeys[i],
            ),
          );
          const proof = new bls.Signature();
          proof.deserialize(f.parts.proofs[i]);
          proof.add(d.sign(m));
          expect(key.verify(proof, m)).toBe(true);
          p.proofs[i] = proof.serialize();
        });
      });
      await expectRejected(shifted, f.context, {
        step: 'proof',
        operatorId: ids[0],
      });

      // Positive control on the unchanged fixture after every negative.
      await expectAccepted(f.sharesData, f.context);
    }
  });

  it('verifier two-fault precedence: the earliest failed stage, then the earliest element, wins', async () => {
    const ids = [5, 6, 7, 8];
    const f = buildFixture({ operatorIds: ids });
    const off = offPolynomialShare(f, 3);
    const badSigma = f.coefficients[0].sign(sigmaMessage(OWNER, 9)).serialize();
    const cases: Array<[string, Uint8Array, unknown, ExpectedFailure]> = [
      [
        'length + encoding',
        concat(
          withParts(f, (p) => {
            p.proofs[0] = identityG2;
          }),
          Uint8Array.of(1),
        ),
        f.context,
        { step: 'length' },
      ],
      [
        'encoding (proof) + signature',
        withParts(f, (p) => {
          p.proofs[3] = identityG2;
          p.signature = badSigma;
        }),
        f.context,
        { step: 'encoding', operatorId: 8 },
      ],
      [
        'encoding: validator key before share key',
        withParts(f, (p) => {
          p.sharePublicKeys[2] = identityG1;
        }),
        { ...f.context, validatorPublicKey: hex(identityG1) },
        { step: 'encoding' },
      ],
      [
        'encoding: share key before σ',
        withParts(f, (p) => {
          p.signature = identityG2;
          p.sharePublicKeys[1] = encoding('g1_x_plus_p');
        }),
        f.context,
        { step: 'encoding', operatorId: 6 },
      ],
      [
        'encoding: σ before proof',
        withParts(f, (p) => {
          p.proofs[0] = identityG2;
          p.signature = encoding('non_subgroup_g2');
        }),
        f.context,
        { step: 'encoding' },
      ],
      [
        'signature + reconstruction',
        withParts(f, (p) => {
          p.signature = badSigma;
          p.sharePublicKeys[3] = off.sharePublicKey;
          p.proofs[3] = off.proof;
        }),
        f.context,
        { step: 'signature' },
      ],
      [
        'reconstruction + proof',
        withParts(f, (p) => {
          p.sharePublicKeys[3] = off.sharePublicKey;
          p.proofs[3] = off.proof;
          p.proofs[0] = signProof(f, 0, { nonce16: 99 });
        }),
        f.context,
        { step: 'reconstruction', operatorId: 8 },
      ],
      [
        'two proofs',
        withParts(f, (p) => {
          p.proofs[3] = signProof(f, 3, { nonce16: 99 });
          p.proofs[1] = signProof(f, 1, { nonce16: 99 });
        }),
        f.context,
        { step: 'proof', operatorId: 6 },
      ],
    ];
    for (const [name, sharesData, context, expected] of cases) {
      await expectRejected(sharesData, context, expected).catch((error) => {
        throw new Error(`${name}: ${String(error)}`);
      });
    }
    await expectAccepted(f.sharesData, f.context);
  });

  it('verifier diagnostics name the step, operator and lengths and carry no secret', async () => {
    const ids = [3, 1099511627779, 1099511627780, 1099511627781];
    const f = buildFixture({ operatorIds: ids });
    const secrets = [
      ...f.coefficients.map((s) => s.serializeToHexStr()),
      ...f.shareSecrets.map((s) => s.serializeToHexStr()),
    ];
    const errors = [
      await expectRejected(f.sharesData.slice(0, -5), f.context, {
        step: 'length',
      }),
      await expectRejected(
        withParts(f, (p) => {
          p.proofs[1] = signProof(f, 1, { nonce16: 1 });
        }),
        f.context,
        { step: 'proof', operatorId: 1099511627779n },
      ),
      await expectRejected(
        withParts(f, (p) => {
          p.sharePublicKeys[2] = identityG1;
        }),
        f.context,
        { step: 'encoding', operatorId: 1099511627780n },
      ),
    ];
    expect(errors[0].message).toContain(String(POP_LENGTHS[4]));
    expect(errors[0].message).toContain(String(POP_LENGTHS[4] - 5));
    for (const error of errors) {
      const text = `${error.message} ${error.stack ?? ''} ${JSON.stringify(
        error,
        (_, value) => (typeof value === 'bigint' ? value.toString() : value),
      )}`.toLowerCase();
      for (const secret of secrets) {
        expect(text).not.toContain(secret.toLowerCase().replace(/^0x/, ''));
      }
    }
  });

  it('verifier checks the call snapshot and keeps concurrent verdicts independent', async () => {
    const f = buildFixture({ operatorIds: [21, 22, 23, 24] });
    const g = buildFixture({
      operatorIds: [31, 32, 33, 34],
      ownerNonce: 65537,
    });

    // Caller mutations after the call starts do not change the verdict.
    const bytes = f.sharesData.slice();
    const context = { ...f.context, operatorIds: [...f.context.operatorIds] };
    const pending = verify(bytes, context);
    bytes[bytes.length - 1] ^= 1;
    context.operatorIds.reverse();
    context.ownerNonce = 99;
    await expect(pending).resolves.toMatchObject({ steps: STEPS });

    const broken = withParts(f, (p) => {
      p.proofs[0] = identityG2;
    });
    const pendingBroken = verify(broken, f.context);
    broken.set(f.sharesData);
    await expect(pendingBroken).rejects.toMatchObject({
      failedStep: 'encoding',
    });

    // Interleaved calls keep their own verdicts.
    const results = await Promise.allSettled([
      verify(f.sharesData, f.context),
      verify(g.sharesData, f.context),
      verify(g.sharesData, g.context),
      verify(f.sharesData, g.context),
      verify(hex(f.sharesData), f.context),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
      'rejected',
      'fulfilled',
    ]);
  });

  it(`verifier seeded sweep over counts, IDs, domains and context (seed 0x${SEED.toString(16)})`, async () => {
    const rand = prng(SEED);
    const pick = <T>(items: readonly T[]): T =>
      items[Math.floor(rand() * items.length)];
    const counts: Record<string, number> = {};
    const bump = (key: string) => {
      counts[key] = (counts[key] ?? 0) + 1;
    };
    const randomId = (): bigint => {
      switch (pick(['small', 'u32', 'safe', 'u64'] as const)) {
        case 'small':
          return BigInt(1 + Math.floor(rand() * 1000));
        case 'u32':
          return 2n ** 32n - 2n + BigInt(Math.floor(rand() * 4));
        case 'safe':
          return BigInt(
            Number.MAX_SAFE_INTEGER - Math.floor(rand() * 1_000_000),
          );
        default:
          return 2n ** 64n - 1n - BigInt(Math.floor(rand() * 1_000_000));
      }
    };
    const randomOwner = () =>
      hex(Uint8Array.from({ length: 20 }, () => Math.floor(rand() * 256)));
    const nonces = [
      0,
      1,
      7,
      65535,
      65536,
      65537,
      131071,
      2 ** 20 + 3,
      2 ** 40 + 11,
    ];
    const domainNames = Object.keys(DOMAINS) as Array<keyof typeof DOMAINS>;

    for (const n of COUNTS) {
      for (let iteration = 0; iteration < 3; iteration += 1) {
        const idSet = new Set<bigint>();
        while (idSet.size < n) idSet.add(randomId());
        const ids = [...idSet].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
        const operatorIds = ids.map((id) =>
          id <= BigInt(Number.MAX_SAFE_INTEGER) && rand() < 0.5
            ? Number(id)
            : id,
        );
        const ownerNonce = pick(nonces);
        const domainName = pick(domainNames);
        const f = buildFixture({
          operatorIds,
          ownerAddress: randomOwner(),
          ownerNonce,
          domain: DOMAINS[domainName],
          salt: iteration * 17 + n,
        });
        const input = rand() < 0.5 ? f.sharesData : hex(f.sharesData);
        const snapshot = f.sharesData.slice();

        await expectAccepted(input, f.context);
        bump(`n${n}/accept`);
        bump(`domain/${domainName}`);
        bump(ownerNonce >= 65536 ? 'nonce/wrapped' : 'nonce/plain');
        if (ids.some((id) => id > 0xffffffffn)) bump('ids/above-32-bit');
        if (ids.some((id) => id > BigInt(Number.MAX_SAFE_INTEGER)))
          bump('ids/above-safe-integer');

        await expectAccepted(input, {
          ...f.context,
          ownerNonce: BigInt(ownerNonce) + 65536n,
        });
        bump(`n${n}/wrap-equivalent-accept`);

        const otherDomain = domainNames.find(
          (d) =>
            DOMAINS[d].contractAddress !== f.context.contractAddress &&
            DOMAINS[d].chainId !== f.context.chainId,
        )!;
        const swapAt = Math.floor(rand() * (n - 1));
        const swapped = [...f.context.operatorIds];
        [swapped[swapAt], swapped[swapAt + 1]] = [
          swapped[swapAt + 1],
          swapped[swapAt],
        ];
        const mismatches: Array<[string, unknown, ExpectedFailure]> = [
          [
            'owner',
            { ...f.context, ownerAddress: randomOwner() },
            { step: 'signature' },
          ],
          [
            'nonce',
            { ...f.context, ownerNonce: BigInt(ownerNonce) + 1n },
            { step: 'signature' },
          ],
          [
            'validator-key',
            {
              ...f.context,
              validatorPublicKey: hex(
                randomSecret().getPublicKey().serialize(),
              ),
            },
            { step: 'signature' },
          ],
          [
            'chain',
            { ...f.context, chainId: f.context.chainId + 1n },
            { step: 'proof', operatorId: ids[0] },
          ],
          [
            'contract',
            {
              ...f.context,
              contractAddress: DOMAINS[otherDomain].contractAddress,
            },
            { step: 'proof', operatorId: ids[0] },
          ],
          [
            'id-order',
            { ...f.context, operatorIds: swapped },
            {
              // The node checks the base (first quorum - 1 shares) and then each later
              // share in order; an adjacent swap at swapAt first mismatches at
              // index max(quorum - 1, swapAt).
              step: 'reconstruction',
              operatorId: swapped[Math.max(quorumOf(n) - 1, swapAt)],
            },
          ],
        ];
        for (const [kind, context, expected] of mismatches) {
          await expectRejected(input, context, expected);
          bump(`n${n}/mismatch/${kind}`);
        }

        const k = Math.floor(rand() * n);
        await expectRejected(
          withParts(f, (p) => {
            p.encryptedKeys[k][Math.floor(rand() * ENC)] ^=
              1 << Math.floor(rand() * 8);
          }),
          f.context,
          { step: 'proof', operatorId: ids[k] },
        );
        bump(`n${n}/fault/ciphertext`);
        await expectRejected(
          withParts(f, (p) => {
            p.signature[SIG - 1] ^= 1;
          }),
          f.context,
          { step: 'encoding' },
        );
        bump(`n${n}/fault/sigma-bit`);
        await expectRejected(
          f.sharesData.slice(0, -(1 + Math.floor(rand() * 399))),
          f.context,
          { step: 'length' },
        );
        bump(`n${n}/fault/truncated`);

        // Rejections leave the caller's bytes untouched.
        expect(f.sharesData).toEqual(snapshot);
        expect(f.sharesData).toEqual(assemble(f.parts));
      }
    }
    console.log(`verifier sweep coverage ${JSON.stringify(counts)}`);
    for (const n of COUNTS) {
      for (const cell of [
        'accept',
        'wrap-equivalent-accept',
        'mismatch/owner',
        'mismatch/nonce',
        'mismatch/validator-key',
        'mismatch/chain',
        'mismatch/contract',
        'mismatch/id-order',
        'fault/ciphertext',
        'fault/sigma-bit',
        'fault/truncated',
      ]) {
        expect(counts[`n${n}/${cell}`] ?? 0, `n${n}/${cell}`).toBeGreaterThan(
          0,
        );
      }
    }
    for (const cell of [
      'nonce/wrapped',
      'nonce/plain',
      'ids/above-32-bit',
      'ids/above-safe-integer',
    ]) {
      expect(counts[cell] ?? 0, cell).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Call-entry ownership of byte inputs.
// A Node Buffer is a Uint8Array whose slice() is a shared view, and a
// subarray() is always a view. Every entry that accepts bytes and awaits or
// retains them must own a copy taken at entry.
// ---------------------------------------------------------------------------

/** Views over caller-owned storage that the caller mutates later. */
const viewKinds = {
  buffer: (bytes: Uint8Array) => {
    const view = Buffer.from(bytes);
    return { view: view as Uint8Array, scribble: () => view.fill(0xa5) };
  },
  subarray: (bytes: Uint8Array) => {
    const backing = new Uint8Array(bytes.length + 16);
    backing.set(bytes, 8);
    return {
      view: backing.subarray(8, 8 + bytes.length),
      scribble: () => backing.fill(0xa5),
    };
  },
} as const;

const failureOf = async (pending: Promise<unknown>) => {
  const error = await pending.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (error === undefined) return undefined;
  const e = error as {
    failedStep?: string;
    operatorId?: bigint;
    message?: string;
  };
  return {
    failedStep: e.failedStep,
    operatorId: e.operatorId,
    message: e.message,
  };
};

describe('verifier call-entry byte ownership', () => {
  beforeAll(blsReady);

  it('verifier keeps the sharesData snapshot for Buffer and subarray inputs mutated before the call settles', async () => {
    const f = buildFixture({ operatorIds: [41, 42, 43, 44] });
    const broken = withParts(f, (p) => {
      p.proofs[1] = signProof(f, 1, { nonce16: 99 });
    });
    const brokenControl = await failureOf(verify(broken, f.context));
    expect(brokenControl?.failedStep).toBe('proof');

    for (const [kind, make] of Object.entries(viewKinds)) {
      // Benign control: unmutated view.
      await expectAccepted(make(f.sharesData).view, f.context);

      // Valid bytes, scribbled after the call starts: still accepted.
      const valid = make(f.sharesData);
      const pendingValid = verify(valid.view, f.context);
      valid.scribble();
      await expect(pendingValid, kind).resolves.toMatchObject({ steps: STEPS });

      // Invalid bytes, repaired after the call starts: same verdict and
      // diagnostics as the unmutated invalid input.
      const invalid = make(broken);
      const pendingInvalid = verify(invalid.view, f.context);
      invalid.view.set(f.sharesData);
      expect(await failureOf(pendingInvalid), kind).toEqual(brokenControl);
    }
  });

  it('verifier keeps the validator public key snapshot for Buffer and subarray context inputs', async () => {
    const f = buildFixture({ operatorIds: [51, 52, 53, 54] });
    const other = randomSecret().getPublicKey().serialize();
    const wrongKeyControl = await failureOf(
      verify(f.sharesData, { ...f.context, validatorPublicKey: hex(other) }),
    );
    expect(wrongKeyControl?.failedStep).toBe('signature');

    for (const [kind, make] of Object.entries(viewKinds)) {
      const own = unhex(f.context.validatorPublicKey);
      await expectAccepted(f.sharesData, {
        ...f.context,
        validatorPublicKey: make(own).view,
      });

      const right = make(own);
      const pendingRight = verify(f.sharesData, {
        ...f.context,
        validatorPublicKey: right.view,
      });
      right.view.set(other);
      await expect(pendingRight, kind).resolves.toMatchObject({ steps: STEPS });

      const wrong = make(other);
      const pendingWrong = verify(f.sharesData, {
        ...f.context,
        validatorPublicKey: wrong.view,
      });
      wrong.view.set(own);
      expect(await failureOf(pendingWrong), kind).toEqual(wrongKeyControl);

      // The normalized registration owns its key bytes.
      const source = make(own);
      const registration = pop().normalizeRegistration({
        ...f.context,
        validatorPublicKey: source.view,
      });
      source.scribble();
      expect(registration.validatorPublicKey, kind).toEqual(own);
    }
  });

  it('verifier registration-signature stage keeps its inputs for Buffer and subarray signatures', async () => {
    const f = buildFixture({ operatorIds: [61, 62, 63, 64] });
    const registration = pop().normalizeRegistration(f.context);
    const badSigma = f.coefficients[0].sign(sigmaMessage(OWNER, 3)).serialize();
    const badControl = await failureOf(
      pop().verifyRegistrationSignature(registration, badSigma),
    );
    expect(badControl?.failedStep).toBe('signature');

    for (const [kind, make] of Object.entries(viewKinds)) {
      await expect(
        pop().verifyRegistrationSignature(
          registration,
          make(f.parts.signature).view,
        ),
      ).resolves.toBeUndefined();

      const good = make(f.parts.signature);
      const pendingGood = pop().verifyRegistrationSignature(
        registration,
        good.view,
      );
      good.view.set(badSigma);
      await expect(pendingGood, kind).resolves.toBeUndefined();

      const bad = make(badSigma);
      const pendingBad = pop().verifyRegistrationSignature(
        registration,
        bad.view,
      );
      bad.view.set(f.parts.signature);
      expect(await failureOf(pendingBad), kind).toEqual(badControl);

      // The registration's key is owned by the snapshot, not the caller.
      const keyView = make(registration.validatorPublicKey);
      const ownedRegistration = {
        ...registration,
        validatorPublicKey: keyView.view,
      };
      const pendingKey = pop().verifyRegistrationSignature(
        ownedRegistration,
        f.parts.signature,
      );
      keyView.scribble();
      await expect(pendingKey, kind).resolves.toBeUndefined();
    }
  });

  it('verifier codec output owns its bytes for Buffer and subarray inputs', () => {
    const f = buildFixture({ operatorIds: [71, 72, 73, 74] });
    for (const [kind, make] of Object.entries(viewKinds)) {
      const source = make(f.sharesData);
      const parsed = pop().parseSharesData(source.view, 4);
      source.scribble();
      expect(parsed.signature, kind).toEqual(f.parts.signature);
      expect(parsed.sharePublicKeys, kind).toEqual(f.parts.sharePublicKeys);
      expect(parsed.encryptedKeys, kind).toEqual(f.parts.encryptedKeys);
      expect(parsed.proofs, kind).toEqual(f.parts.proofs);

      const encoded = pop().encodeSharesData({
        signature: make(f.parts.signature).view,
        sharePublicKeys: f.parts.sharePublicKeys.map((k) => make(k).view),
        encryptedKeys: f.parts.encryptedKeys,
        proofs: f.parts.proofs,
      });
      expect(encoded, kind).toEqual(f.sharesData);
    }
  });

  it('verifier synchronous stages give the same verdicts for Buffer and subarray inputs and retain nothing', () => {
    const f = buildFixture({ operatorIds: [81, 82, 83, 84] });
    const registration = pop().normalizeRegistration(f.context);
    const pk = registration.validatorPublicKey;
    for (const [kind, make] of Object.entries(viewKinds)) {
      const parsedViews = {
        layout: 'pop' as const,
        signature: make(f.parts.signature).view,
        sharePublicKeys: f.parts.sharePublicKeys.map((k) => make(k).view),
        encryptedKeys: f.parts.encryptedKeys.map((k) => make(k).view),
        proofs: f.parts.proofs.map((k) => make(k).view),
      };
      expect(
        () => pop().checkEncodings(make(pk).view, parsedViews, f.ids),
        kind,
      ).not.toThrow();
      expect(() =>
        pop().validateSharePublicKeys(
          make(pk).view,
          f.ids,
          parsedViews.sharePublicKeys,
        ),
      ).not.toThrow();
      expect(() =>
        pop().verifyProofs(registration, f.ids, parsedViews),
      ).not.toThrow();

      const shareKey = make(f.parts.sharePublicKeys[0]);
      const ciphertext = make(f.parts.encryptedKeys[0]);
      const digest = pop().sharePoPMessage(
        registration,
        shareKey.view,
        f.ids[0],
        ciphertext.view,
      );
      const preimage = pop().buildSharePoPPreimage(
        registration,
        shareKey.view,
        f.ids[0],
        ciphertext.view,
      );
      shareKey.scribble();
      ciphertext.scribble();
      expect(hex(digest), kind).toBe(
        hex(
          keccak(
            referencePreimage(
              f.registration,
              f.parts.sharePublicKeys[0],
              f.ids[0],
              f.parts.encryptedKeys[0],
            ),
          ),
        ),
      );
      expect(preimage, kind).toEqual(
        referencePreimage(
          f.registration,
          f.parts.sharePublicKeys[0],
          f.ids[0],
          f.parts.encryptedKeys[0],
        ),
      );
    }
  });
});
