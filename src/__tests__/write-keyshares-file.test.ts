import { type ConfigReturnType } from '@/config';
import { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import mockKeySharesItemWithOperators from '@/libs/ssv-keys/KeyShares/__test__/mock-key-shares/item-with-operators.json';
import { createShares } from '@/libs/ssv-keys/share-pop/create';
import { writeKeysharesFile } from '@/libs/utils/methods/write-keyshares-file';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getAddress } from 'viem';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// Migrated for PoP: the legacy fixture's operators, owner and nonce now produce
// a genuine PoP item for Hoodi; the writer emits v2.0.0 with the complete item
// and its domain fields. Lookup, created-at, no-lookup and missing-owner
// assertions are kept.
const HOODI = {
  chainId: 560048,
  contractAddress: '0x58410Bef803ECd7E63B23664C586A6DB72DAf59c',
} as const;
let popItem: KeySharesItem;
let popPayload: {
  sharesData: string;
  publicKey: string;
  operatorIds: number[];
};
let expectedItem: Record<string, unknown>;

beforeAll(async () => {
  popItem = await createShares({
    validatorSecretKey:
      '0x1f2e3d4c5b6a79881726354453627180f0e1d2c3b4a5968778695a4b3c2d1e0f',
    operators: mockKeySharesItemWithOperators.data.operators,
    ownerAddress: mockKeySharesItemWithOperators.data.ownerAddress,
    nonce: mockKeySharesItemWithOperators.data.ownerNonce,
    network: 'hoodi',
  });
  popPayload = {
    sharesData: popItem.payload.sharesData,
    publicKey: popItem.payload.publicKey,
    operatorIds: [...popItem.payload.operatorIds],
  };
  expectedItem = {
    data: {
      ownerNonce: mockKeySharesItemWithOperators.data.ownerNonce,
      ownerAddress: getAddress(
        mockKeySharesItemWithOperators.data.ownerAddress,
      ),
      publicKey: popItem.payload.publicKey,
      operators: mockKeySharesItemWithOperators.data.operators,
      chainId: HOODI.chainId,
      contractAddress: HOODI.contractAddress,
    },
    payload: popPayload,
  };
});

const mockOperators = mockKeySharesItemWithOperators.data.operators.map(
  (operator) => ({
    id: String(operator.id),
    publicKey: Buffer.from(operator.operatorKey, 'base64').toString('utf-8'),
    validatorCount: '0',
    isPrivate: false,
    whitelisted: [],
    whitelistedContract: '0x0000000000000000000000000000000000000000',
  }),
);

const createMockConfig = () =>
  ({
    chain: { id: HOODI.chainId },
    contractAddresses: { setter: HOODI.contractAddress },
    api: {
      getOperators: vi.fn().mockResolvedValue({
        blockNumber: 1,
        operators: mockOperators,
      }),
    },
  }) as unknown as ConfigReturnType;

describe('writeKeysharesFile', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(
      tempDirs.map((dir) => rm(dir, { recursive: true, force: true })),
    );
    tempDirs.length = 0;
  });

  it('writes a webapp-ready keyshares file from payload-only shares', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'ssv-sdk-keyshares-'));
    tempDirs.push(tempDir);
    const targetPath = join(tempDir, 'nested', 'keyshares.json');
    const config = createMockConfig();

    await writeKeysharesFile(config, {
      path: targetPath,
      shares: [popPayload],
      ownerAddress: mockKeySharesItemWithOperators.data.ownerAddress,
      nonce: mockKeySharesItemWithOperators.data.ownerNonce,
    });

    const content = JSON.parse(await readFile(targetPath, 'utf-8'));

    expect(config.api.getOperators).toHaveBeenCalledWith({
      operatorIds:
        mockKeySharesItemWithOperators.payload.operatorIds.map(String),
    });
    expect(content).toMatchObject({
      version: 'v2.0.0',
      shares: [expectedItem],
    });
    expect(content.shares).toEqual([expectedItem]);
    expect(typeof content.createdAt).toBe('string');
  });

  it('uses provided operators without fetching them from the subgraph', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'ssv-sdk-keyshares-'));
    tempDirs.push(tempDir);
    const targetPath = join(tempDir, 'keyshares.json');
    const config = createMockConfig();

    await writeKeysharesFile(config, {
      path: targetPath,
      shares: [popPayload],
      ownerAddress: mockKeySharesItemWithOperators.data.ownerAddress,
      nonce: mockKeySharesItemWithOperators.data.ownerNonce,
      operators: mockKeySharesItemWithOperators.data.operators,
    });

    const content = JSON.parse(await readFile(targetPath, 'utf-8'));

    expect(config.api.getOperators).not.toHaveBeenCalled();
    expect(content.version).toBe('v2.0.0');
    expect(content.shares).toEqual([expectedItem]);
  });

  it('writes a webapp-ready keyshares file from KeySharesItem instances', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'ssv-sdk-keyshares-'));
    tempDirs.push(tempDir);
    const targetPath = join(tempDir, 'keyshares.json');
    const config = createMockConfig();
    const item = await KeySharesItem.fromJson(popItem);

    expect(item.error).toBeUndefined();

    await writeKeysharesFile(config, {
      path: targetPath,
      shares: [item],
    });

    const content = JSON.parse(await readFile(targetPath, 'utf-8'));

    expect(config.api.getOperators).not.toHaveBeenCalled();
    expect(content.version).toBe('v2.0.0');
    expect(content.shares).toEqual([expectedItem]);
  });

  it('rejects payload-only shares when owner metadata is missing', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'ssv-sdk-keyshares-'));
    tempDirs.push(tempDir);

    await expect(
      writeKeysharesFile(createMockConfig(), {
        path: join(tempDir, 'keyshares.json'),
        shares: [popPayload],
      }),
    ).rejects.toThrow(
      'writeKeysharesFile requires ownerAddress and nonce when shares contain payload-only keyshares.',
    );
  });

  it('rejects empty share collections', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'ssv-sdk-keyshares-'));
    tempDirs.push(tempDir);

    await expect(
      writeKeysharesFile(createMockConfig(), {
        path: join(tempDir, 'keyshares.json'),
        shares: [],
      }),
    ).rejects.toThrow(
      'writeKeysharesFile requires at least one keyshares item to write a file.',
    );
  });
});
