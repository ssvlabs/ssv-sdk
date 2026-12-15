import type { IOperator } from './IOperator.ts';
import type { IOperatorData } from './IOperatorData.ts';

export interface IKeySharesData {
  ownerNonce?: number | null;
  ownerAddress?: string | null;
  publicKey?: string | null;
  operators?: IOperatorData[] | null;
  chainId?: number | null;
  contractAddress?: string | null;
  update(data: IKeySharesPartialData): void;
  validate(): void;
  get operatorIds(): number[];
  get operatorPublicKeys(): string[];
}

export interface IKeySharesPartialData {
  ownerNonce?: number | null;
  ownerAddress?: string | null;
  publicKey?: string | null;
  operators?: IOperator[] | null;
  chainId?: number | null;
  contractAddress?: string | null;
}
