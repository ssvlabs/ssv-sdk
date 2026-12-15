import { beforeAll, describe, expect, it } from 'vitest';

import { KeySharesItem } from '@/libs/ssv-keys/KeyShares/KeySharesItem';
import mockKeySharesItemWithOperators from './mock-key-shares/item-with-operators.json';

let keySharesItem: KeySharesItem;

describe('KeyShares.buildSharesFromBytes', () => {
  beforeAll(async () => {
    keySharesItem = new KeySharesItem();
  });

  it('should correctly build shares from valid bytes and operator count', () => {
    const bytes = mockKeySharesItemWithOperators.payload.sharesData;
    const operatorCount =
      mockKeySharesItemWithOperators.payload.operatorIds.length;

    const result = keySharesItem.buildSharesFromBytes(bytes, operatorCount);

    const expectedSharesPublicKeys = [
      '0x94cea87c658901ea00149e2b04ff14a57fe19e9487e6f91442cbf2142543c9aae0959a0c4a6dd67941bec2310b89f93f',
      '0xa00b29a17b86d76c5e1eda34df10c3fe65283413fd105333f76ee4029a457158a9fb33d1ef93abf811e70dcdccef4f1f',
      '0x84e2b44fc937863d8be4cef0f5584f4af14ec950f2d1dbb7301b3f316565985a9ea1676c1277e9280467adb6d9a69f05',
      '0x80d3a4a9c4b8b6b5f9753b51abac9f23397f5d50217785cb5245106f99f4e821d1f762c87f13b45ea7ebe4adeffd7d28',
    ];
    // Independently sliced 256-byte ciphertext slots of the legacy layout
    // σ (96) ‖ PK_1..PK_4 (4 × 48) ‖ Enc_1..Enc_4 (4 × 256): Enc_i starts at
    // byte 96 + 4 × 48 + 256 × (i - 1). Base64 of each slot, computed outside
    // the SDK from the fixture bytes.
    const expectedEncyptedSharesPublicKeys = [
      'NFs8n65Yvl9mK6n+YQ/HrgGX50jCllQrlLyWXfJbyOLJJMy4ZC4feDmctNan+bZEHUSPMjbKUaLzIJ01fDGYi13m83hCpTsBRBpx6oZ/zqDKEzPf+S+/8QvEzHjn0W79J5L9vLAfBJkDPYIu02dnVbflOTIQdG9JUiUpnCOsZRSJRF+eIxCx5xukiG3/o/rPrGWQDAUZoKcYidX9Z3Jnsul8YsKkRwo7jqSzH737ZhfFLT2ZxgUHMs93w6AAA8wtZrvh9WcairDU5+tst+0hv7dwrsX3PlNrRSRQxXvvu+ofiaQnKi98m6nF6h3rBxxDW/J3zoWvsXN3ZSb976a71g==',
      'a0JcxLX7BEhGC3nF7dUjKfL37bir4BXL5xmWNCZJUVVRbBLbmPFvHZ/inXvSPdRBs+Ybfkp6Der5DyoardLVYwyrzlocooDmBShlRK8BsGg3knuiYvHJtzR9DMCkSw0ITTOGHXW2dVKdxYo0/friNrnHpw8Dk5jCePuPWy0c/QXrp9FQfAquyVPME8k4foMX813FsuTtC5aZd4rQ/LUEWwzamaqND3bluG5oTNvokHhXcafFqjH4AAaMDKprc/O+v/jMAMv3zAcsWMzgELBal9zMs9P9oM6STHy0kkL5yrQtRxXLksa4fFQ8pVul88TrW6UqMMWRDdyf7ZXGEONJkw==',
      'rtDCfsk49EbvLTCAkmUQ8VWa/yzz4FYXxvbvibIL+c97xQUlA/EUAzg7c7kDDTteMWkXDeliX5HDWB7dZacAlHXU0ZDsJueGuhujQNP2BX5sBo0S4kRP7uQSCrhht4JR4VI+hIHAM4Xgk40BK0kuneSi1L4x1cip0FSiU6DoV07O3itNzqGtNtHEFYhg1+DdZEIZSrxVSckBih+EdNytzsCb3JTxclKf8h1KUAMhsQvi1xbcELbYhAwKphH3oaG66uNHRafeODIhTxqjp6hYufYYMDNyk4D1pkv9cje7Cxb+BWFKakBu/wZrjzX+j0d+RXE0U7DXV3alw4I1A/UKfQ==',
      'hY2VGElTGTzJymyNQPv9GcUUthh0mGarKmaV5Kl6brdHwMm7cEpi7ls6mTiypfSFzqqFn1lJKBut2TtJNaAUpFRvc9OuKRkcE8qTAnb+NkoR1R3keCWZbuZRD1IBUBQRE67GdSEw4JNMQwIk8XE8bysKMdlOKOrq72zRU6T0K/bmDBD89CQyPkFstgpj0xDdTGdNFL+OG2Y0q32z4jkn11McgbgxXUsMSgiywThvJJqO89s9J/gZitoiB5QhJhTlgTADAtj1rMNEmPjySTWtkob8+BC6SrgnjZ1UP8dC8IDvWW8xlFHs8mkiPaAJaFMtRqbKc4SO0bI+iPxUN6jmvQ==',
    ];
    expect(result.sharesPublicKeys).toEqual(expectedSharesPublicKeys);
    expect(result.encryptedKeys).toEqual(expectedEncyptedSharesPublicKeys);
    expect(result.sharesPublicKeys).toHaveLength(operatorCount);
    expect(result.encryptedKeys).toHaveLength(operatorCount);
  });

  it('should handle invalid byte string format', () => {
    const invalidBytes = 'not a valid hex string';
    const operatorCount = 4;

    expect(() =>
      keySharesItem.buildSharesFromBytes(invalidBytes, operatorCount),
    ).toThrow();
  });

  it('should handle invalid operator count', () => {
    const bytes = mockKeySharesItemWithOperators.payload.sharesData;
    const invalidOperatorCount = -1;

    expect(() =>
      keySharesItem.buildSharesFromBytes(bytes, invalidOperatorCount),
    ).toThrow();
  });

  // Negative controls on the facade (added with PoP support; no base assertion
  // changed). The layout follows from the length alone: 96 + 304n (legacy) or
  // 96 + 400n (PoP); every other length is rejected.
  it('should reject a legacy payload truncated by one byte', () => {
    const bytes = mockKeySharesItemWithOperators.payload.sharesData;
    expect(() =>
      keySharesItem.buildSharesFromBytes(bytes.slice(0, -2), 4),
    ).toThrow();
  });

  it('should reject a legacy payload with one trailing byte', () => {
    const bytes = mockKeySharesItemWithOperators.payload.sharesData;
    expect(() => keySharesItem.buildSharesFromBytes(`${bytes}00`, 4)).toThrow();
  });

  it('should reject odd-length and non-hex payloads', () => {
    const bytes = mockKeySharesItemWithOperators.payload.sharesData;
    expect(() => keySharesItem.buildSharesFromBytes(`${bytes}0`, 4)).toThrow();
    expect(() =>
      keySharesItem.buildSharesFromBytes(`${bytes.slice(0, -2)}zz`, 4),
    ).toThrow();
    expect(() =>
      keySharesItem.buildSharesFromBytes(bytes.slice(2), 4),
    ).toThrow();
  });

  it('should reject a payload whose length does not fit the operator count', () => {
    const bytes = mockKeySharesItemWithOperators.payload.sharesData;
    for (const operatorCount of [1, 3, 5, 7, 10, 13]) {
      expect(() =>
        keySharesItem.buildSharesFromBytes(bytes, operatorCount),
      ).toThrow();
    }
  });

  it('should reject non-positive and non-integer operator counts', () => {
    const bytes = mockKeySharesItemWithOperators.payload.sharesData;
    for (const operatorCount of [0, -4, 4.5, Number.NaN, Infinity]) {
      expect(() =>
        keySharesItem.buildSharesFromBytes(bytes, operatorCount),
      ).toThrow();
    }
  });
});
