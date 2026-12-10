import { Public } from '@app/common';
import type { CurrentWxUserType } from '@app/member';
import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { WxUser } from '../../common/decorators/wx-user.decorator';
import { WxAuthService } from './auth.service';
import { LoginDto, RefreshDto } from './dto/auth.dto';

@ApiTags('小程序认证')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: WxAuthService) {}
  @Post('login')
  @Public()
  @ApiOperation({ summary: '微信登录' })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.code);
  }
  @Post('refresh')
  @Public()
  @ApiOperation({ summary: '轮换刷新令牌' })
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }
  @Post('logout')
  @ApiOperation({ summary: '退出当前会话' })
  logout(@WxUser() user: CurrentWxUserType) {
    return this.auth.logout(user);
  }
}

/** Registered only by explicit development/test mock configuration. */
@ApiTags('小程序开发登录')
@Controller('auth')
export class MockAuthController {
  constructor(private readonly auth: WxAuthService) {}
  @Post('mock-login')
  @Public()
  @ApiOperation({ summary: '固定开发身份登录' })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  mockLogin() {
    return this.auth.mockLogin();
  }
}
