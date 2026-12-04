import { contracts, hoodi } from '@/config/chains';
import { operators } from '@/mock';
import { createMockConfig } from '@/mock/config';
import keystores from '@/mock/keystores.json';
import { SSVSDK } from '@/sdk';
import {
  createPublicClient,
  custom,
  getAddress,
  hexToBytes,
  type Hex,
  type PublicClient,
} from 'viem';
import { describe, expect, it } from 'vitest';

// Migrated for PoP: the Hardhat pair is replaced by a Hoodi-configured local
// fixture with an offline client, so the same entry point still returns an
// array with the three fields, now in the PoP layout with the four recorded
// registration values.
const OWNER = '0xe25583099ba105d9ec0a67f5ae86d90e50036425';

describe('SSV Keys', () => {
  it(
    'can extract keys from keystore',
    async () => {
      const requests: unknown[] = [];
      const publicClient = createPublicClient({
        chain: hoodi,
        transport: custom({
          request: async (request: unknown) => {
            requests.push(request);
            throw new Error('offline test: no RPC');
          },
        }),
      }) as unknown as PublicClient;
      // The test mock api (src/mock/api.ts) starts `publicClient.watchEvent`
      // when the config is built; neutralize it so every recorded request
      // comes from the SDK path under test.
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

      const extracted = await sdk.utils.generateKeyShares({
        keystore: JSON.stringify(keystores),
        keystorePassword: '123123123',
        operatorKeys: operators.keys,
        operatorIds: operators.ids.map((id) => Number(id)),
        ownerAddress: OWNER,
        nonce: 1,
      });

      expect(extracted).toBeTruthy();
      expect(Array.isArray(extracted)).toBe(true);
      expect(extracted[0]).toEqual(
        expect.objectContaining({
          sharesData: expect.any(String),
          publicKey: expect.any(String),
          operatorIds: operators.ids.map((id) => Number(id)),
        }),
      );

      // Added by the migration: PoP layout and recorded metadata.
      expect(extracted).toHaveLength(1);
      expect(hexToBytes(extracted[0].sharesData as Hex).length).toBe(
        96 + 400 * operators.ids.length,
      );
      expect(
        (extracted[0] as unknown as { registration: unknown }).registration,
      ).toEqual({
        ownerAddress: getAddress(OWNER),
        ownerNonce: 1,
        chainId: 560048,
        contractAddress: '0x58410Bef803ECd7E63B23664C586A6DB72DAf59c',
      });
      expect(requests).toHaveLength(0);
    },
    {
      timeout: 60000,
    },
  );
});
