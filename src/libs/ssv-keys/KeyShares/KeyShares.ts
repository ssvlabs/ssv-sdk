import equalVersion from 'semver/functions/eq';
import validVersion from 'semver/functions/valid';

import { SSVKeysException } from '@/libs/ssv-keys/exceptions/base';
import { IsOptional, ValidateNested, validateSync } from 'class-validator';
import type { KeySharesItem } from './KeySharesItem';
import { isPoPKeySharesItem, readKeySharesItem } from './KeySharesItem';
import {
  itemLayout,
  KeySharesFileError,
  LEGACY_WRITE_REFUSAL,
  ownedInput,
  POP_FILE_VERSION,
  verifiedFileItem,
} from '../share-pop/file';

/**
 * Represents a collection of KeyShares items with functionality for serialization,
 * deserialization, and validation.
 */
export class KeyShares {
  @IsOptional()
  @ValidateNested({ each: true })
  private shares: KeySharesItem[];

  constructor(shares: KeySharesItem[] = []) {
    this.shares = [...shares];
  }

  /**
   * Add a single KeyShares item to the collection.
   * @param keySharesItem The KeyShares item to add.
   */
  add(keySharesItem: KeySharesItem): void {
    this.shares.push(keySharesItem);
  }

  list(): KeySharesItem[] {
    return this.shares;
  }

  /**
   * Validate the KeyShares instance using class-validator.
   * @returns The validation result.
   */
  validate(): any {
    validateSync(this);
  }

  /**
   * Converts the KeyShares instance to a `v2.0.0` JSON string. Every item must
   * be a PoP item whose current contents equal a successful full
   * verification; legacy, mixed, unknown and empty collections are refused.
   * @returns The JSON string representation of the KeyShares instance.
   */
  toJson(): string {
    if (this.shares.length === 0) {
      throw new KeySharesFileError(
        'A v2.0.0 keyshares file needs at least one PoP keyshares item',
      );
    }
    const legacy = this.shares.findIndex(
      (item) => !isPoPKeySharesItem(item) && itemLayout(item) === 'legacy',
    );
    if (legacy !== -1) {
      throw new KeySharesFileError(
        `Keyshares item ${legacy} is in the legacy layout: ${LEGACY_WRITE_REFUSAL}`,
      );
    }
    const shares = this.shares.map((item, index) => {
      if (!isPoPKeySharesItem(item)) {
        throw new KeySharesFileError(
          `Keyshares item ${index} is not a PoP keyshares item`,
        );
      }
      return verifiedFileItem(item);
    });
    return JSON.stringify(
      {
        version: POP_FILE_VERSION,
        createdAt: new Date().toISOString(),
        shares,
      },
      null,
      2,
    );
  }

  /**
   * Initialize the KeyShares instance from JSON or object data.
   * @param content The JSON string or object to initialize from.
   * @returns The KeyShares instance.
   * @throws Error if the version is incompatible or the shares array is invalid.
   */
  static async fromJson(content: string | any): Promise<KeyShares> {
    // One owned copy before any await: later caller changes to the file or
    // its shares[] never reach the items read.
    const body =
      typeof content === 'string' ? JSON.parse(content) : ownedInput(content);

    if (!validVersion(body.version)) {
      throw new SSVKeysException(
        `The file for keyshares must contain a version mark provided by ssv-keys.`,
      );
    }

    const isPoPFile = equalVersion(body.version, POP_FILE_VERSION);
    if (
      !isPoPFile &&
      !equalVersion(body.version, 'v1.1.0') &&
      !equalVersion(body.version, 'v1.2.0')
    ) {
      throw new SSVKeysException(
        `The keyshares file you are attempting to reuse does not have the same version (v1.1.0, v1.2.0 or v2.0.0) as supported by ssv-keys`,
      );
    }
    // The file version fixes the layout of every item (v2.0.0: PoP).
    const expected = {
      layout: isPoPFile ? ('pop' as const) : ('legacy' as const),
      version: body.version as string,
    };

    const instance = new KeyShares();
    instance.shares = [];

    if (Array.isArray(body.shares)) {
      // Process each item in the array
      for (const item of body.shares) {
        instance.shares.push(await readKeySharesItem(item, expected));
      }
    } else {
      // Handle old format (single item)
      instance.shares.push(await readKeySharesItem(body, expected));
    }
    return instance;
  }
}
