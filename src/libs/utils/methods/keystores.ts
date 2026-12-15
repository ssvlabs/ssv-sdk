import type { ConfigReturnType } from '@/config/create';
import {
  EthereumWalletError,
  KeyStorePasswordError,
} from '@/libs/ssv-keys/exceptions/keystore';
import type { KeySharesPayload } from '@/libs/ssv-keys/KeyShares/KeySharesData/KeySharesPayload';
import { SSVKeys } from '@/libs/ssv-keys/SSVKeys';
import {
  createSharesFor,
  ShareCreationError,
} from '@/libs/ssv-keys/share-pop/create';
import { resolveShareNetworkByInstance } from '@/libs/ssv-keys/share-pop/networks';

type GenerateKeySharesArgs = {
  operatorKeys: string[];
  operatorIds: number[];
  keystore: string | string[];
  keystorePassword: string;
  ownerAddress: string;
  nonce: number;
};

/**
 * Decrypt each keystore and create its shares in the PoP layout, for the
 * network the instance registers on: its chain ID and setter contract must be
 * one entry of the share network table. Keystore `i` is signed for
 * `nonce + i`. Each returned payload carries the owner, nonce, chain ID and
 * contract it was signed for in `registration`. Any failure rejects the whole
 * call; no partial array is returned.
 */
export const generateKeyShares = async (
  config: ConfigReturnType,
  args: GenerateKeySharesArgs,
): Promise<KeySharesPayload[]> => {
  // The network is selected before any keystore is read.
  const network = resolveShareNetworkByInstance(
    config?.chain?.id,
    config?.contractAddresses?.setter,
  );
  if (typeof args !== 'object' || args === null) {
    throw new ShareCreationError('arguments', 'expected one argument object');
  }
  const keystores = Array.isArray(args.keystore)
    ? [...args.keystore]
    : [args.keystore];
  const { operatorKeys, operatorIds, ownerAddress, nonce } = args;
  if (
    !Array.isArray(operatorKeys) ||
    !Array.isArray(operatorIds) ||
    operatorKeys.length !== operatorIds.length
  ) {
    throw new ShareCreationError(
      'operators',
      'operatorKeys and operatorIds must be arrays of the same length',
    );
  }
  if (
    typeof nonce !== 'number' ||
    !Number.isSafeInteger(nonce) ||
    nonce < 0 ||
    !Number.isSafeInteger(nonce + keystores.length - 1)
  ) {
    throw new ShareCreationError(
      'nonce',
      'owner nonce must be a nonnegative safe integer for every keystore',
    );
  }
  const operators = operatorKeys.map((operatorKey, index) => ({
    id: operatorIds[index],
    operatorKey,
  }));

  const ssvKeys = new SSVKeys();
  const payloads: KeySharesPayload[] = [];
  for (let i = 0; i < keystores.length; i++) {
    let validatorSecretKey: string;
    try {
      ({ privateKey: validatorSecretKey } = await ssvKeys.extractKeys(
        keystores[i],
        args.keystorePassword,
      ));
    } catch (error) {
      // Known keystore errors carry fixed messages; anything else may quote
      // or attach the caller's keystore, so only a generic reason is given.
      const reason =
        error instanceof EthereumWalletError ||
        error instanceof KeyStorePasswordError
          ? error.message
          : 'not a valid keystore';
      throw new ShareCreationError(
        'keystore',
        `keystore ${i} could not be decrypted: ${reason}`,
      );
    }
    const item = await createSharesFor(network, {
      validatorSecretKey,
      operators,
      ownerAddress,
      nonce: nonce + i,
      network: network.name,
    });
    const payload = item.payload;
    payload.registration = {
      ownerAddress: item.data.ownerAddress as string,
      ownerNonce: nonce + i,
      chainId: network.chainId,
      contractAddress: network.contractAddress,
    };
    payloads.push(payload);
  }
  return payloads;
};
