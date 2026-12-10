import { Public } from '@app/common';
import type { CurrentWxUserType } from '@app/member';
import { PaymentService } from '@app/payment';
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WxUser } from '../../common/decorators/wx-user.decorator';
import {
  CreatePaymentDto,
  MockResultDto,
  PaymentListDto,
} from './dto/req-payment.dto';

@ApiTags('小程序支付')
@ApiBearerAuth()
@Controller('payments')
export class PaymentController {
  constructor(private readonly payment: PaymentService) {}
  @Public()
  @Get('product')
  @ApiOperation({ summary: '示例商品与支付能力' })
  product() {
    return this.payment.product();
  }
  @Post()
  @ApiOperation({ summary: '幂等创建本人支付订单' })
  create(
    @WxUser() user: CurrentWxUserType,
    @Body() dto: CreatePaymentDto,
    @Headers('idempotency-key') key: string,
  ) {
    return this.payment.create(user, dto.productCode, key);
  }
  @Get()
  @ApiOperation({ summary: '本人支付记录' })
  list(@WxUser() user: CurrentWxUserType, @Query() dto: PaymentListDto) {
    return this.payment.list({
      wxUserId: user.id,
      skip: dto.skip,
      take: dto.take,
    });
  }
  @Get(':id')
  @ApiOperation({ summary: '本人订单详情' })
  async detail(@WxUser() user: CurrentWxUserType, @Param('id') id: string) {
    return this.payment.summary(await this.payment.owned(user.id, id));
  }
  @Post(':id/prepay')
  @ApiOperation({ summary: '原单预支付参数' })
  prepay(@WxUser() user: CurrentWxUserType, @Param('id') id: string) {
    return this.payment.prepay(user, id);
  }
  @Post(':id/sync')
  @ApiOperation({ summary: '核对本人原单状态' })
  async sync(@WxUser() user: CurrentWxUserType, @Param('id') id: string) {
    await this.payment.owned(user.id, id);
    return this.payment.sync(id);
  }
}
@ApiTags('演示支付（仅开发模式）')
@Controller('payments')
export class MockPaymentController {
  constructor(private readonly payment: PaymentService) {}
  @Post(':id/mock-result')
  @ApiOperation({ summary: '选择演示支付结果' })
  result(
    @WxUser() user: CurrentWxUserType,
    @Param('id') id: string,
    @Body() dto: MockResultDto,
  ) {
    return this.payment.mockResult(user, id, dto.result);
  }
}
