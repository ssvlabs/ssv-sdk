import type {
  IKeySharesData,
  IKeySharesPartialData,
} from '@/libs/ssv-keys/interfaces';
import type { OperatorData } from '@/libs/ssv-keys/KeyShares/KeySharesData/OperatorData';
import {
  IsNumber,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
  validateSync,
} from 'class-validator';
import { operatorSortedList } from '../../helpers/operator.helper';
import {
  OpeatorsListValidator,
  OwnerAddressValidator,
  OwnerNonceValidator,
  PublicKeyValidator,
} from './validators';

export class KeySharesData implements IKeySharesData {
  @IsOptional()
  @IsNumber()
  @OwnerNonceValidator()
  public ownerNonce?: number | null = null;

  @IsOptional()
  @IsString()
  @OwnerAddressValidator()
  public ownerAddress?: string | null = null;

  @IsOptional()
  @IsString()
  @Length(98, 98)
  @PublicKeyValidator()
  public publicKey?: string | null = null;

  @IsOptional()
  @ValidateNested({ each: true })
  @OpeatorsListValidator()
  public operators?: OperatorData[] | null = null;

  /**
   * Registration domain of a PoP item: chain ID (positive safe integer)
   * and the SSVNetwork setter (EIP-55). Declared without an initializer so
   * that items without them (legacy files) keep their exact shape.
   */
  declare public chainId?: number | null;

  declare public contractAddress?: string | null;

  update(data: IKeySharesPartialData) {
    if (data.ownerAddress) {
      this.ownerAddress = data.ownerAddress;
    }
    if (typeof data.ownerNonce === 'number') {
      this.ownerNonce = data.ownerNonce;
    }
    if (data.publicKey) {
      this.publicKey = data.publicKey;
    }
    if (data.operators) {
      this.operators = operatorSortedList(data.operators);
    }
    // Domain fields: presence is copied whatever the value, so a source
    // that supplies one with no valid value stays fail-closed for readers.
    if (Object.prototype.hasOwnProperty.call(data, 'chainId')) {
      this.chainId = data.chainId;
    }
    if (Object.prototype.hasOwnProperty.call(data, 'contractAddress')) {
      this.contractAddress = data.contractAddress;
    }
  }

  /**
   * Do all possible validations.
   */
  async validate(): Promise<any> {
    validateSync(this);
  }

  /**
   * Get the list of operators IDs.
   */
  get operatorIds(): number[] {
    if (!this.operators?.length) {
      return [];
    }
    return this.operators.map((operator) => parseInt(String(operator.id), 10));
  }

  /**
   * Get the list of operators public keys.
   */
  get operatorPublicKeys(): string[] {
    if (!this.operators?.length) {
      return [];
    }
    return this.operators.map((operator) => String(operator.operatorKey));
  }
}
