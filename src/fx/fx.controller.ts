import { Controller, Get, Query, Req } from '@nestjs/common';
import { FxService } from './fx.service';

@Controller('fx')
export class FxController {
  constructor(private readonly fx: FxService) {}

  @Get('rates')
  rates() {
    return this.fx.getRates();
  }

  @Get('detect')
  detect(@Req() req: any) {
    return this.fx.detectFromHeaders(req?.headers);
  }

  @Get('convert')
  convert(
    @Query('amount') amount: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.fx.convert(Number(amount), from || 'NGN', to || 'NGN');
  }
}
