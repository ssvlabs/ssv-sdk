import type { ConfigReturnType } from '@/config';
import { contracts, hoodi } from '@/config/chains';
import { SSVKeysException } from '@/libs/ssv-keys/exceptions/base';
import { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import { SharePoPVerificationError } from '@/libs/ssv-keys/share-pop';
import { ShareMetadataError } from '@/libs/ssv-keys/share-pop/metadata';
import { createShares } from '@/libs/ssv-keys/share-pop/create';
import { validateSharesPreRegistration } from '@/libs/utils/methods';
import { mockFetchedOperators, operators as mockOperators } from '@/mock';
import { createMockConfig } from '@/mock/config';
import inconsistent_operator_ids_keyshares from '@/mock/keyshares/inconsistent_operator_ids_keyshares.json';
import invalid_operator_key_keyshares from '@/mock/keyshares/invalid_operator_key_keyshares.json';
import invalid_shares_data_keyshares from '@/mock/keyshares/invalid_shares_data_keyshares.json';
import valid_keyshares from '@/mock/keyshares/valid_keyshares.json';
import 'hardhat';
import { SSVSDK } from '@/sdk';
import type { Operator } from '@/types/operator';
import { KeysharesValidationError } from '@/utils/keyshares';
import { initializeContract } from 'hardhat/contract-helpers';
import { merge } from 'lodash-es';
import {
  createCipheriv,
  createHash,
  pbkdf2Sync,
  randomBytes,
} from 'node:crypto';
import {
  bytesToHex,
  createPublicClient,
  custom,
  getAddress,
  hexToBytes,
  keccak256,
  toBytes,
  zeroAddress,
  type Hex,
  type PublicClient,
} from 'viem';
import { describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// PoP fixtures for the pre-registration tests migrated to PoP: the same
// owner, nonces 833..841 and operators as `valid_keyshares.json`, now as
// verified PoP items for Hoodi (the instance below is configured for Hoodi).
// The legacy fixtures stay for the reader tests and for not-registrable checks.
// ---------------------------------------------------------------------------
const HOODI = {
  chainId: 560048,
  contractAddress: '0x80b1D93D1b27d0C2f6Bf11F8A29337537De575d2',
} as const;
const STAGE = {
  chainId: 560048,
  contractAddress: '0xA1563c18f5d95E82c5BA0512416722EA8243Ae27',
} as const;
const FILE_OWNER = getAddress(valid_keyshares.shares[0].data.ownerAddress);
const SAFE = getAddress('0x5afe5afe5afe5afe5afe5afe5afe5afe5afe0001');
const WALLET = '0x012f55B6Cc5D57F943F1E79cF00214B652513f88';
const popOperators = mockFetchedOperators.map((o) => ({
  id: Number(o.id),
  operatorKey: o.publicKey,
}));
const secretFor = (label: string): Hex => {
  const bytes = keccak256(toBytes(`cp3/keyshares/${label}`), 'bytes');
  bytes[0] = 0x1f;
  return bytesToHex(bytes);
};
const createPoP = (
  label: string,
  nonce: number,
  owner: string = FILE_OWNER,
  network: 'hoodi' | 'hoodi-stage' = 'hoodi',
) =>
  createShares({
    validatorSecretKey: secretFor(label),
    operators: popOperators,
    ownerAddress: owner,
    nonce,
    network,
  });
const fileItemOf = (item: KeySharesItem) => ({
  data: {
    ownerNonce: item.data.ownerNonce,
    ownerAddress: item.data.ownerAddress,
    publicKey: item.data.publicKey,
    operators: item.data.operators,
    chainId: item.data.chainId,
    contractAddress: item.data.contractAddress,
  },
  payload: {
    sharesData: item.payload.sharesData,
    publicKey: item.payload.publicKey,
    operatorIds: [...item.payload.operatorIds],
  },
});
const bareOf = (item: KeySharesItem) => ({
  sharesData: item.payload.sharesData,
  publicKey: item.payload.publicKey,
  operatorIds: [...item.payload.operatorIds],
});
/** Generated-payload form, with its `registration` metadata. */
const withRegistration = (item: KeySharesItem) => ({
  ...bareOf(item),
  registration: {
    ownerAddress: item.data.ownerAddress as string,
    ownerNonce: item.data.ownerNonce as number,
    chainId: item.data.chainId as number,
    contractAddress: item.data.contractAddress as string,
  },
});
const flipByte = (hex: string, offset: number) => {
  const bytes = hexToBytes(hex as Hex);
  bytes[offset] ^= 0x01;
  return bytesToHex(bytes);
};

const popItems = await Promise.all(
  Array.from({ length: 9 }, (_, k) => createPoP(`file-${k}`, 833 + k)),
);
const valid_pop_keyshares = {
  version: 'v2.0.0',
  createdAt: '2026-12-03T00:00:00.000Z',
  shares: popItems.map(fileItemOf),
};

const mockConfig = {
  chain: { id: HOODI.chainId },
  contractAddresses: { setter: HOODI.contractAddress },
  walletClient: {
    account: {
      address: '0x012f55B6Cc5D57F943F1E79cF00214B652513f88',
    },
  },
  contract: {
    ssv: {
      read: {
        getValidatorsPerOperatorLimit: vi.fn().mockResolvedValue(500),
      },
    },
  },
  api: {
    getOwnerNonce: vi.fn().mockResolvedValue({ blockNumber: 1, nonce: 833 }),
    getValidator: vi
      .fn()
      .mockResolvedValue({ blockNumber: 1, validator: null }),
    getOperators: vi.fn().mockResolvedValue({
      blockNumber: 1,
      operators: mockFetchedOperators.map(
        (o) =>
          ({
            id: String(o.id),
            publicKey: o.publicKey,
            validatorCount: '5',
            isPrivate: false,
            whitelisted: [],
            whitelistedContract: zeroAddress,
          }) satisfies Operator,
      ),
    }),
  },
} as unknown as ConfigReturnType;

describe('Keyshares', async () => {
  const { ssvNetwork, ssvNetworkViews, ssvToken, wallets, publicClient } =
    await initializeContract();

  const sdk = new SSVSDK(
    createMockConfig({
      addresses: {
        setter: ssvNetwork.address,
        getter: ssvNetworkViews.address,
        token: ssvToken.address,
      },
      publicClient,
      walletClient: wallets[0],
      chain: publicClient.chain,
    }),
  );

  const { operators } = await sdk.api.getOperators({
    operatorIds: mockOperators.ids.map(String),
  });

  it('can validate valid keyshares', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const result = await validateSharesPreRegistration(mockConfig, {
      operatorIds: mockOperators.ids.map(String),
      keyshares: valid_pop_keyshares,
    });
    expect(result).toBeDefined();
    expect(result.available.length).toBe(9);
    expect(result.incorrect.length).toBe(0);
    expect(result.registered.length).toBe(0);
  });

  it('reports the corresponding legacy file as not registrable', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const legacyConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 833 }),
      },
    }) as unknown as ConfigReturnType;

    const result = await validateSharesPreRegistration(legacyConfig, {
      operatorIds: mockOperators.ids.map(String),
      keyshares: valid_keyshares,
    });
    expect(result.available.length).toBe(0);
    expect(result.notRegistrable.length).toBe(9);
    result.notRegistrable.forEach(({ item, reason }) => {
      expect(item).toBeInstanceOf(KeySharesItem);
      expect(reason).toMatch(/1\.1\.1/);
    });
    expect(legacyConfig.api.getOwnerNonce).not.toHaveBeenCalled();
  });

  it('uses explicit ownerAddress during pre-registration validation', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const ownerAddress = valid_pop_keyshares.shares[0].data
      .ownerAddress as `0x${string}`;
    const customConfig = merge({}, mockConfig, {
      walletClient: {
        account: {
          address: '0x9999999999999999999999999999999999999999',
        },
      },
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 833 }),
      },
    }) as unknown as ConfigReturnType;

    const result = await validateSharesPreRegistration(customConfig, {
      operatorIds: mockOperators.ids.map(String),
      keyshares: valid_pop_keyshares,
      ownerAddress,
    });

    expect(result.available.length).toBe(9);
    expect(customConfig.api.getOwnerNonce).toHaveBeenCalledWith({
      owner: ownerAddress,
    });
  });

  it('can validate payload-only keyshares without nonce checks', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const payloadConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 833 }),
        getValidator: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, validator: null }),
      },
    } satisfies Partial<ConfigReturnType>);

    const payloads = valid_pop_keyshares.shares.map((share) => share.payload);

    const result = await validateSharesPreRegistration(payloadConfig, {
      operatorIds: mockOperators.ids.map(String),
      keyshares: payloads,
    });

    expect(result).toBeDefined();
    expect(result.available.length).toBe(payloads.length);
    expect(result.incorrect.length).toBe(0);
    expect(result.registered.length).toBe(0);
    expect(payloadConfig.api.getOwnerNonce).not.toHaveBeenCalled();
    // Added: bare PoP payloads are explicitly unverified.
    expect(result.unverified.length).toBe(payloads.length);
    expect(result.notRegistrable.length).toBe(0);
  });

  it('reports legacy-length bare payloads as not registrable', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const payloadConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 833 }),
      },
    }) as unknown as ConfigReturnType;
    const payloads = valid_keyshares.shares.map((share) => share.payload);

    const result = await validateSharesPreRegistration(payloadConfig, {
      operatorIds: mockOperators.ids.map(String),
      keyshares: payloads,
    });

    expect(result.available.length).toBe(0);
    expect(result.unverified.length).toBe(0);
    expect(result.notRegistrable.length).toBe(payloads.length);
    result.notRegistrable.forEach(({ reason }) =>
      expect(reason).toMatch(/1\.1\.1/),
    );
    expect(payloadConfig.api.getOwnerNonce).not.toHaveBeenCalled();
  });

  it('should throw for payload operator mismatch', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const payloadConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 833 }),
        getValidator: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, validator: null }),
      },
    } satisfies Partial<ConfigReturnType>);

    const payloads = valid_pop_keyshares.shares.map((share) => ({
      ...share.payload,
      operatorIds: [1, 2, 3, 4],
    }));

    await expect(
      validateSharesPreRegistration(payloadConfig, {
        operatorIds: mockOperators.ids.map(String),
        keyshares: payloads,
      }),
    ).rejects.toThrow(KeysharesValidationError);
  });

  it('should throw for invalid nonce', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const invalidNonceConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 832 }),
      },
    } satisfies Partial<ConfigReturnType>);

    await expect(
      validateSharesPreRegistration(invalidNonceConfig, {
        operatorIds: mockOperators.ids.map(String),
        keyshares: valid_pop_keyshares,
      }),
    ).rejects.toThrowError(
      /No available keyshares to register\. 9 keyshares have incorrect nonce/,
    );
  });

  it('should throw for no nonce', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const noNonceConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: undefined }),
      },
    } satisfies Partial<ConfigReturnType>);

    await expect(
      validateSharesPreRegistration(noNonceConfig, {
        operatorIds: mockOperators.ids.map(String),
        keyshares: valid_pop_keyshares,
      }),
    ).rejects.toThrowError('Failed to get owner nonce');
  });

  it('should take into account registered validators', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const registeredValidatorsConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 833 }),
        getValidator: vi.fn().mockImplementation(({ id }) => {
          // return true for the last validator as if it is registered
          return Promise.resolve({
            blockNumber: 1,
            validator:
              id === valid_pop_keyshares.shares.at(-1)?.data.publicKey
                ? { id }
                : null,
          });
        }),
      },
    } satisfies Partial<ConfigReturnType>);

    const result = await validateSharesPreRegistration(
      registeredValidatorsConfig,
      {
        operatorIds: mockOperators.ids.map(String),
        keyshares: valid_pop_keyshares,
      },
    );
    expect(result).toBeDefined();
    expect(result.available.length).toBe(8);
    expect(result.incorrect.length).toBe(0);
    expect(result.registered.length).toBe(1);
  });

  it('should throw if every validator is registered', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const registeredValidatorsConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOwnerNonce: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, nonce: 833 }),
        getValidator: vi
          .fn()
          .mockResolvedValue({ blockNumber: 1, validator: { id: '0x1' } }),
      },
    } satisfies Partial<ConfigReturnType>);

    await expect(
      validateSharesPreRegistration(registeredValidatorsConfig, {
        operatorIds: mockOperators.ids.map(String),
        keyshares: valid_pop_keyshares,
      }),
    ).rejects.toThrow('All validators are already registered');
  });

  it('should throw when validator lookup fails', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const unavailableSubgraphConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getValidator: vi.fn().mockRejectedValue(new Error('rate limited')),
      },
    } satisfies Partial<ConfigReturnType>);

    await expect(
      validateSharesPreRegistration(unavailableSubgraphConfig, {
        operatorIds: mockOperators.ids.map(String),
        keyshares: valid_pop_keyshares,
      }),
    ).rejects.toThrow('rate limited');
  });

  it('should throw for invalid operator key', async () => {
    await expect(
      sdk.utils.validateKeysharesJSON({
        account: '0x012f55B6Cc5D57F943F1E79cF00214B652513f88',
        operators,
        keyshares: invalid_operator_key_keyshares,
      }),
    ).rejects.toThrow(SSVKeysException);
  });

  it('should throw for invalid shares data', async () => {
    await expect(
      sdk.utils.validateKeysharesJSON({
        account: '0x012f55B6Cc5D57F943F1E79cF00214B652513f88',
        operators,
        keyshares: invalid_shares_data_keyshares,
      }),
    ).rejects.toThrow(SSVKeysException);
  });

  it('should throw for inconsistent operator IDs', async () => {
    await expect(
      sdk.utils.validateKeysharesJSON({
        account: '0x012f55B6Cc5D57F943F1E79cF00214B652513f88',
        operators,
        keyshares: inconsistent_operator_ids_keyshares,
      }),
    ).rejects.toThrow(KeysharesValidationError);
  });

  it('should throw an error when operator is not found', async () => {
    const invalidOperators = mockFetchedOperators.slice(0, 3);

    await expect(
      sdk.utils.validateKeysharesJSON({
        account: '0x012f55B6Cc5D57F943F1E79cF00214B652513f88',
        operators: invalidOperators,
        keyshares: valid_keyshares,
      }),
    ).rejects.toThrow(KeysharesValidationError);
  });

  it('should throw when operator is private and account is not whitelisted', async () => {
    const { validateSharesPreRegistration } =
      await import('../libs/utils/methods');

    const privateOperatorConfig = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOperators: vi.fn().mockResolvedValue({
          blockNumber: 1,
          operators: mockFetchedOperators.map(
            (o) =>
              ({
                id: String(o.id),
                publicKey: o.publicKey,
                validatorCount: '5',
                isPrivate: true,
                whitelisted: ['0x1234567890123456789012345678901234567890'],
                whitelistedContract: zeroAddress,
              }) satisfies Operator,
          ),
        }),
      },
    } satisfies Partial<ConfigReturnType>);

    await expect(
      validateSharesPreRegistration(privateOperatorConfig, {
        operatorIds: mockOperators.ids.map(String),
        keyshares: valid_pop_keyshares,
      }),
    ).rejects.toThrow(
      /Operator \d+ is private and the account is not whitelisted/,
    );
  });

  it('should throw when operator has reached max validator count', async () => {
    const maxedOutOperators = merge({}, mockConfig, {
      api: {
        ...mockConfig.api,
        getOperators: vi.fn().mockResolvedValue({
          blockNumber: 1,
          operators: mockFetchedOperators.map(
            (o) =>
              ({
                id: String(o.id),
                publicKey: o.publicKey,
                validatorCount: '500',
                isPrivate: false,
                whitelisted: [],
                whitelistedContract: zeroAddress,
              }) satisfies Operator,
          ),
        }),
      },
    } satisfies Partial<ConfigReturnType>);

    await expect(
      validateSharesPreRegistration(maxedOutOperators, {
        operatorIds: mockOperators.ids.map(String),
        keyshares: valid_pop_keyshares,
      }),
    ).rejects.toThrow(/Operator \d+ has reached the limit of 500 validators/);
  });
});

// ---------------------------------------------------------------------------
// Pre-registration over metadata-bearing and bare PoP inputs.
// Expectations follow the agreed pre-registration policy; freshness is the
// base SDK's ordered `nonce + i` rule, applied to the ordered unregistered
// metadata-bearing subsequence.
// ---------------------------------------------------------------------------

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
    description: 'cp3 synthetic keystore',
    pubkey: '',
    path: 'm/12381/3600/0/0/0',
    uuid: '00000000-0000-4000-8000-000000000003',
    version: 4,
  });
};

type PreRegConfig = ConfigReturnType & {
  api: {
    getOwnerNonce: ReturnType<typeof vi.fn>;
    getValidator: ReturnType<typeof vi.fn>;
    getOperators: ReturnType<typeof vi.fn>;
  };
};
const preRegConfig = (
  opts: {
    nonce?: unknown;
    registered?: string[];
    domain?: { chainId: number; contractAddress: string };
    operators?: typeof mockFetchedOperators;
    validatorCount?: string;
    limit?: number;
    isPrivate?: boolean;
  } = {},
) => {
  const registered = new Set(
    (opts.registered ?? []).map((k) => k.toLowerCase()),
  );
  const domain = opts.domain ?? HOODI;
  return {
    chain: { id: domain.chainId },
    contractAddresses: { setter: domain.contractAddress },
    walletClient: { account: { address: WALLET } },
    contract: {
      ssv: {
        read: {
          getValidatorsPerOperatorLimit: vi
            .fn()
            .mockResolvedValue(opts.limit ?? 500),
        },
      },
    },
    api: {
      getOwnerNonce: vi.fn().mockResolvedValue({
        blockNumber: 1,
        nonce: 'nonce' in opts ? opts.nonce : 833,
      }),
      getValidator: vi.fn().mockImplementation(({ id }) =>
        Promise.resolve({
          blockNumber: 1,
          validator:
            typeof id === 'string' && registered.has(id.toLowerCase())
              ? { id }
              : null,
        }),
      ),
      getOperators: vi.fn().mockResolvedValue({
        blockNumber: 1,
        operators: (opts.operators ?? mockFetchedOperators).map(
          (o) =>
            ({
              id: String(o.id),
              publicKey: o.publicKey,
              validatorCount: opts.validatorCount ?? '5',
              isPrivate: opts.isPrivate ?? false,
              whitelisted: [],
              whitelistedContract: zeroAddress,
            }) satisfies Operator,
        ),
      }),
    },
  } as unknown as PreRegConfig;
};
const OPERATOR_IDS = mockOperators.ids.map(String);
const keysOf = (items: KeySharesItem[]) =>
  items.map((i) => i.payload.publicKey);

describe('PoP pre-registration', async () => {
  const metaItems = await Promise.all(
    Array.from({ length: 4 }, (_, k) => createPoP(`meta-${k}`, 900 + k)),
  );
  const bareItems = await Promise.all(
    Array.from({ length: 4 }, (_, k) => createPoP(`bare-${k}`, 5 + k, SAFE)),
  );
  const safeItems = await Promise.all(
    Array.from({ length: 2 }, (_, k) => createPoP(`safe-${k}`, 70 + k, SAFE)),
  );
  const stageItem = await createPoP('stage-0', 900, FILE_OWNER, 'hoodi-stage');
  const wrapItems = await Promise.all(
    [65535, 65536, 65537].map((n, k) => createPoP(`wrap-${k}`, n)),
  );
  const bare = bareItems.map(bareOf);

  it('pop generated payloads from sdk.utils.generateKeyShares verify and pass freshness', async () => {
    const publicClient = createPublicClient({
      chain: hoodi,
      transport: custom({
        request: async () => {
          throw new Error('offline test: no RPC');
        },
      }),
    }) as unknown as PublicClient;
    (publicClient as unknown as { watchEvent: () => () => void }).watchEvent =
      () => () =>
        undefined;
    const sdk = new SSVSDK(
      createMockConfig({
        addresses: contracts[hoodi.id],
        publicClient,
        chain: hoodi,
      }),
    );
    const password = 'cp3-password';
    const generated = await sdk.utils.generateKeyShares({
      keystore: ['gen-0', 'gen-1', 'gen-2'].map((l) =>
        makeKeystore(secretFor(l), password),
      ),
      keystorePassword: password,
      operatorKeys: popOperators.map((o) => o.operatorKey),
      operatorIds: popOperators.map((o) => o.id),
      ownerAddress: FILE_OWNER,
      nonce: 833,
    });
    const config = preRegConfig({ nonce: 833 });
    const result = await validateSharesPreRegistration(config, {
      operatorIds: OPERATOR_IDS,
      keyshares: generated,
    });
    expect(result.available).toHaveLength(3);
    expect(result.incorrect).toHaveLength(0);
    expect(result.unverified).toHaveLength(0);
    expect(result.notRegistrable).toHaveLength(0);
    expect(config.api.getOwnerNonce).toHaveBeenCalledWith({
      owner: getAddress(WALLET),
    });
    // The wallet is the effective owner here; with the file owner explicit:
    const explicit = await validateSharesPreRegistration(preRegConfig(), {
      operatorIds: OPERATOR_IDS,
      keyshares: generated,
      ownerAddress: FILE_OWNER,
    }).catch((e) => e);
    expect(explicit).not.toBeInstanceOf(Error);
  });

  it('pop direct items: a single item and an item array', async () => {
    const single = await validateSharesPreRegistration(
      preRegConfig({ nonce: 900 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: metaItems[0],
        ownerAddress: FILE_OWNER,
      },
    );
    expect(keysOf(single.available)).toEqual(keysOf([metaItems[0]]));
    const array = await validateSharesPreRegistration(
      preRegConfig({ nonce: 900 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: metaItems,
        ownerAddress: FILE_OWNER,
      },
    );
    expect(keysOf(array.available)).toEqual(keysOf(metaItems));
    expect(array.unverified).toHaveLength(0);
    // A direct item is verified again, not trusted: a changed proof fails.
    const tampered = await KeySharesItem.fromJson(metaItems[1]);
    tampered.payload.sharesData = flipByte(
      tampered.payload.sharesData,
      96 + 304 * 4 + 10,
    );
    const failure = await validateSharesPreRegistration(
      preRegConfig({ nonce: 900 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: [metaItems[0], tampered],
        ownerAddress: FILE_OWNER,
      },
    ).catch((e) => e);
    expect(failure).toBeInstanceOf(SharePoPVerificationError);
  });

  it('pop v2.0.0 file as string and object', async () => {
    for (const keyshares of [
      valid_pop_keyshares,
      JSON.stringify(valid_pop_keyshares),
    ]) {
      const config = preRegConfig({ nonce: 833 });
      const result = await validateSharesPreRegistration(config, {
        operatorIds: OPERATOR_IDS,
        keyshares,
        ownerAddress: FILE_OWNER,
      });
      expect(result.available).toHaveLength(9);
      expect(result.unverified).toHaveLength(0);
    }
  });

  it('pop explicit Safe owner binds the proof owner and the nonce query', async () => {
    const config = preRegConfig({ nonce: 70 });
    const result = await validateSharesPreRegistration(config, {
      operatorIds: OPERATOR_IDS,
      keyshares: safeItems.map(withRegistration),
      ownerAddress: SAFE,
    });
    expect(result.available).toHaveLength(2);
    expect(config.api.getOwnerNonce).toHaveBeenCalledWith({ owner: SAFE });
    // Wallet fallback is a different owner than the proofs were signed for.
    const walletConfig = preRegConfig({ nonce: 70 });
    await expect(
      validateSharesPreRegistration(walletConfig, {
        operatorIds: OPERATOR_IDS,
        keyshares: safeItems.map(withRegistration),
      }),
    ).rejects.toThrow(/owner/i);
    expect(walletConfig.api.getOwnerNonce).not.toHaveBeenCalled();
  });

  it('pop bare neighbors around a valid metadata-bearing payload', async () => {
    const config = preRegConfig({ nonce: 900 });
    const meta = withRegistration(metaItems[0]);
    const result = await validateSharesPreRegistration(config, {
      operatorIds: OPERATOR_IDS,
      keyshares: [bare[0], meta, bare[1]],
      ownerAddress: FILE_OWNER,
    });
    expect(result.available.map((i) => i.payload.publicKey)).toEqual([
      bare[0].publicKey,
      meta.publicKey,
      bare[1].publicKey,
    ]);
    expect(result.unverified.map((i) => i.payload.publicKey)).toEqual([
      bare[0].publicKey,
      bare[1].publicKey,
    ]);
    result.unverified.forEach((u) => expect(result.available).toContain(u));
    expect(result.incorrect).toHaveLength(0);
    expect(config.api.getOwnerNonce).toHaveBeenCalledTimes(1);
  });

  it('pop bare neighbors around a stale metadata-bearing payload', async () => {
    const config = preRegConfig({ nonce: 900 });
    const stale = withRegistration(metaItems[1]); // nonce 901, trusted 900
    const result = await validateSharesPreRegistration(config, {
      operatorIds: OPERATOR_IDS,
      keyshares: [bare[0], stale, bare[1]],
      ownerAddress: FILE_OWNER,
    });
    expect(result.incorrect.map((i) => i.payload.publicKey)).toEqual([
      stale.publicKey,
    ]);
    expect(result.available.map((i) => i.payload.publicKey)).toEqual([
      bare[0].publicKey,
      bare[1].publicKey,
    ]);
    expect(result.unverified).toHaveLength(2);
  });

  it('pop bare neighbors around incomplete metadata: the whole call fails', async () => {
    const shapes: Array<[string, unknown]> = [];
    for (const drop of [
      'chainId',
      'contractAddress',
      'ownerNonce',
      'ownerAddress',
    ]) {
      const p = withRegistration(metaItems[0]);
      delete (p.registration as Record<string, unknown>)[drop];
      shapes.push([drop, p]);
    }
    shapes.push([
      'undefined registration',
      { ...bareOf(metaItems[0]), registration: undefined },
    ]);
    shapes.push([
      'null registration',
      { ...bareOf(metaItems[0]), registration: null },
    ]);
    for (const [name, incomplete] of shapes) {
      const config = preRegConfig({ nonce: 900 });
      const outcome = await validateSharesPreRegistration(config, {
        operatorIds: OPERATOR_IDS,
        keyshares: [bare[0], incomplete, bare[1]] as never,
        ownerAddress: FILE_OWNER,
      }).catch((e) => e);
      expect(outcome, name).toBeInstanceOf(SSVKeysException);
      expect(config.api.getOwnerNonce, name).not.toHaveBeenCalled();
    }
  });

  it('pop item with owner and nonce but no domain is incomplete, never unverified', async () => {
    const noDomain = fileItemOf(metaItems[0]) as Record<string, any>;
    delete noDomain.data.chainId;
    delete noDomain.data.contractAddress;
    const item = await KeySharesItem.fromJson(noDomain);
    for (const keyshares of [
      item,
      [item],
      { version: 'v2.0.0', createdAt: 'x', shares: [noDomain] },
    ]) {
      await expect(
        validateSharesPreRegistration(preRegConfig({ nonce: 900 }), {
          operatorIds: OPERATOR_IDS,
          keyshares,
          ownerAddress: FILE_OWNER,
        }),
      ).rejects.toThrow(ShareMetadataError);
    }
  });

  it('pop proof-valid payload for the wrong setter is rejected separately', async () => {
    const config = preRegConfig({ nonce: 900 });
    await expect(
      validateSharesPreRegistration(config, {
        operatorIds: OPERATOR_IDS,
        keyshares: [bare[0], withRegistration(stageItem)],
        ownerAddress: FILE_OWNER,
      }),
    ).rejects.toThrow(/contract/i);
    expect(config.api.getOwnerNonce).not.toHaveBeenCalled();
    // The same payload on the stage instance is valid.
    const stage = await validateSharesPreRegistration(
      preRegConfig({ nonce: 900, domain: STAGE }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: [withRegistration(stageItem)],
        ownerAddress: FILE_OWNER,
      },
    );
    expect(stage.available).toHaveLength(1);
  });

  it('pop nonce ordering, registered entries and logical nonces above 65,535', async () => {
    const [m0, m1] = metaItems.map(withRegistration);
    const ordered = await validateSharesPreRegistration(
      preRegConfig({ nonce: 900 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: [m0, m1],
        ownerAddress: FILE_OWNER,
      },
    );
    expect(ordered.available).toHaveLength(2);
    const reordered = await validateSharesPreRegistration(
      preRegConfig({ nonce: 900 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: [m1, bare[0], m0],
        ownerAddress: FILE_OWNER,
      },
    );
    expect(reordered.incorrect.map((i) => i.payload.publicKey)).toEqual([
      m1.publicKey,
    ]);
    expect(reordered.available.map((i) => i.payload.publicKey)).toEqual([
      bare[0].publicKey,
      m0.publicKey,
    ]);
    const afterRegistration = await validateSharesPreRegistration(
      preRegConfig({ nonce: 901, registered: [m0.publicKey] }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: [m0, m1],
        ownerAddress: FILE_OWNER,
      },
    );
    expect(
      afterRegistration.registered.map((i) => i.payload.publicKey),
    ).toEqual([m0.publicKey]);
    expect(afterRegistration.available.map((i) => i.payload.publicKey)).toEqual(
      [m1.publicKey],
    );
    const wrapped = await validateSharesPreRegistration(
      preRegConfig({ nonce: 65535 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: wrapItems.map(withRegistration),
        ownerAddress: FILE_OWNER,
      },
    );
    expect(wrapped.available).toHaveLength(3);
    // Trusted logical nonce 1 is not 65,537 even though both sign as 1.
    const aliased = await validateSharesPreRegistration(
      preRegConfig({ nonce: 1 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: [bare[0], withRegistration(wrapItems[2])],
        ownerAddress: FILE_OWNER,
      },
    );
    expect(aliased.incorrect).toHaveLength(1);
  });

  it('pop unavailable required nonce is never replaced by bare neighbors', async () => {
    const meta = withRegistration(metaItems[0]);
    await expect(
      validateSharesPreRegistration(preRegConfig({ nonce: undefined }), {
        operatorIds: OPERATOR_IDS,
        keyshares: [bare[0], meta, bare[1]],
        ownerAddress: FILE_OWNER,
      }),
    ).rejects.toThrow('Failed to get owner nonce');
    const failing = preRegConfig();
    failing.api.getOwnerNonce.mockRejectedValue(new Error('subgraph down'));
    await expect(
      validateSharesPreRegistration(failing, {
        operatorIds: OPERATOR_IDS,
        keyshares: [bare[0], meta],
        ownerAddress: FILE_OWNER,
      }),
    ).rejects.toThrow('subgraph down');
  });

  it('pop changed proof or reordered operator IDs cannot downgrade to bare', async () => {
    const changed = withRegistration(metaItems[0]);
    changed.sharesData = flipByte(changed.sharesData, 96 + 304 * 4 + 50);
    const reordered = withRegistration(metaItems[0]);
    reordered.operatorIds = [
      reordered.operatorIds[1],
      reordered.operatorIds[0],
      ...reordered.operatorIds.slice(2),
    ];
    for (const [name, meta] of [
      ['changed proof', changed],
      ['reordered ids', reordered],
    ] as const) {
      const config = preRegConfig({ nonce: 900 });
      const outcome = await validateSharesPreRegistration(config, {
        operatorIds: OPERATOR_IDS,
        keyshares: [bare[0], meta, bare[1]],
        ownerAddress: FILE_OWNER,
      }).catch((e) => e);
      expect(outcome, name).toBeInstanceOf(SharePoPVerificationError);
      expect(config.api.getOwnerNonce, name).not.toHaveBeenCalled();
    }
  });

  it('pop missing operators fail before metadata or bare handling', async () => {
    const config = preRegConfig({
      nonce: 900,
      operators: mockFetchedOperators.slice(0, 3),
    });
    await expect(
      validateSharesPreRegistration(config, {
        operatorIds: OPERATOR_IDS,
        keyshares: [bare[0], withRegistration(metaItems[0])],
        ownerAddress: FILE_OWNER,
      }),
    ).rejects.toThrow(KeysharesValidationError);
  });

  it('pop bare-only input is unverified with no nonce query', async () => {
    const config = preRegConfig({ nonce: 900 });
    const result = await validateSharesPreRegistration(config, {
      operatorIds: OPERATOR_IDS,
      keyshares: bare,
    });
    expect(result.available).toHaveLength(4);
    expect(result.unverified).toHaveLength(4);
    expect(result.incorrect).toHaveLength(0);
    expect(result.notRegistrable).toHaveLength(0);
    expect(config.api.getOwnerNonce).not.toHaveBeenCalled();
  });

  it('pop legacy-only file, item, item array and bare calls are not registrable (1.1.1)', async () => {
    const legacyItems = (
      await Promise.all(
        valid_keyshares.shares.map((share) => KeySharesItem.fromJson(share)),
      )
    ).slice(0, 2);
    legacyItems.forEach((i) => expect(i.error).toBeUndefined());
    const inputs: Array<[string, unknown, number]> = [
      ['file', valid_keyshares, 9],
      ['file string', JSON.stringify(valid_keyshares), 9],
      ['item', legacyItems[0], 1],
      ['item array', legacyItems, 2],
      ['bare', valid_keyshares.shares.map((s) => s.payload), 9],
    ];
    for (const [name, keyshares, count] of inputs) {
      const config = preRegConfig({ nonce: 833 });
      const result = await validateSharesPreRegistration(config, {
        operatorIds: OPERATOR_IDS,
        keyshares: keyshares as never,
        ownerAddress: FILE_OWNER,
      });
      expect(result.available, name).toHaveLength(0);
      expect(result.notRegistrable, name).toHaveLength(count);
      result.notRegistrable.forEach(({ item, reason }) => {
        expect(item).toBeInstanceOf(KeySharesItem);
        expect(reason).toMatch(/1\.1\.1/);
      });
      expect(config.api.getOwnerNonce, name).not.toHaveBeenCalled();
    }
  });

  it('pop mixed legacy bare and PoP entries are classified individually', async () => {
    const legacyBare = valid_keyshares.shares[0].payload;
    const config = preRegConfig({ nonce: 900 });
    const result = await validateSharesPreRegistration(config, {
      operatorIds: OPERATOR_IDS,
      keyshares: [legacyBare, bare[0], withRegistration(metaItems[0])],
      ownerAddress: FILE_OWNER,
    });
    expect(
      result.notRegistrable.map(({ item }) => item.payload.publicKey),
    ).toEqual([legacyBare.publicKey]);
    expect(result.available.map((i) => i.payload.publicKey)).toEqual([
      bare[0].publicKey,
      metaItems[0].payload.publicKey,
    ]);
    expect(result.unverified.map((i) => i.payload.publicKey)).toEqual([
      bare[0].publicKey,
    ]);
  });

  it('pop neither-layout bare payload is rejected', async () => {
    const odd = { ...bare[0], sharesData: bare[0].sharesData.slice(0, -2) };
    await expect(
      validateSharesPreRegistration(preRegConfig(), {
        operatorIds: OPERATOR_IDS,
        keyshares: [odd, bare[1]],
      }),
    ).rejects.toThrow();
  });

  it('pop status, private-operator and capacity causes with metadata-bearing inputs', async () => {
    const metas = metaItems.slice(0, 2).map(withRegistration);
    await expect(
      validateSharesPreRegistration(
        preRegConfig({ nonce: 900, registered: metas.map((m) => m.publicKey) }),
        {
          operatorIds: OPERATOR_IDS,
          keyshares: metas,
          ownerAddress: FILE_OWNER,
        },
      ),
    ).rejects.toThrow('All validators are already registered');
    await expect(
      validateSharesPreRegistration(preRegConfig({ nonce: 899 }), {
        operatorIds: OPERATOR_IDS,
        keyshares: metas,
        ownerAddress: FILE_OWNER,
      }),
    ).rejects.toThrow(
      /No available keyshares to register\. 2 keyshares have incorrect nonce/,
    );
    await expect(
      validateSharesPreRegistration(
        preRegConfig({ nonce: 900, isPrivate: true }),
        {
          operatorIds: OPERATOR_IDS,
          keyshares: metas,
          ownerAddress: FILE_OWNER,
        },
      ),
    ).rejects.toThrow(/is private and the account is not whitelisted/);
    // Capacity counts every available entry, bare ones included: 5 + 3 > 7.
    await expect(
      validateSharesPreRegistration(preRegConfig({ nonce: 900, limit: 7 }), {
        operatorIds: OPERATOR_IDS,
        keyshares: [...metas, bare[0]],
        ownerAddress: FILE_OWNER,
      }),
    ).rejects.toThrow(/has reached the limit of 7 validators/);
    const fits = await validateSharesPreRegistration(
      preRegConfig({ nonce: 900, limit: 8 }),
      {
        operatorIds: OPERATOR_IDS,
        keyshares: [...metas, bare[0]],
        ownerAddress: FILE_OWNER,
      },
    );
    expect(fits.available).toHaveLength(3);
  });
});
