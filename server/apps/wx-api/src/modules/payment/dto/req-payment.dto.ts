import { PaginationDto } from '@app/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';
export class CreatePaymentDto {
  @ApiProperty({ enum: ['template-demo'] })
  @IsIn(['template-demo'])
  productCode: string;
}
export class MockResultDto {
  @ApiProperty({ enum: ['success', 'cancel', 'fail', 'pending'] })
  @IsString()
  @IsIn(['success', 'cancel', 'fail', 'pending'])
  result: string;
}
export class PaymentListDto extends PaginationDto {}
