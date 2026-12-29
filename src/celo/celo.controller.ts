import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { IsIn, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { PinGuard } from '../pin.guard';
import { CeloAgentService } from './agent.service';
import { CeloService } from './celo.service';
import { TextileService } from './textile.service';
import {
  MiniPayRampAsset,
  MiniPayRampProvider,
  createMiniPayRampOrder,
  fetchMiniPayRampQuote,
  fetchPartnaOrderStatus,
  getMiniPayRampStatus,
  verifyPartnaWebhookSignature,
} from './minipay-ramp';

class CeloWithdrawDto {
  @IsString()
  toAddress!: string;

  @IsNumber()
  @Min(500)
  @Max(50000)
  amount!: number;
}

class CryptoWithdrawDto {
  @IsString()
  toAddress!: string;

  @IsNumber()
  @Min(0.5)
  @Max(100000)
  amount!: number;

  @IsOptional()
  @IsString()
  routeId?: string;
}

class FxQuoteDto {
  @IsIn(['USDT_TO_CNGN', 'CNGN_TO_USDT'])
  direction!: 'USDT_TO_CNGN' | 'CNGN_TO_USDT';

  @IsNumber()
  @Min(1)
  amount!: number;
}

class UsdcAmountDto {
  @IsNumber()
  @Min(0.01)
  @Max(100000)
  amount!: number;
}

class NgnAmountDto {
  @IsNumber()
  @Min(100)
  @Max(10000000)
  amount!: number;
}

class MiniPayRampQuoteDto {
  @IsOptional()
  @IsIn(['partna', 'fonbnk'])
  provider?: MiniPayRampProvider;

  @IsOptional()
  @IsIn(['USDC', 'USDT', 'cUSD'])
  asset?: MiniPayRampAsset;

  @IsNumber()
  @Min(500)
  @Max(5000000)
  amountNgn!: number;
}

class MiniPayRampOrderDto {
  @IsOptional()
  @IsIn(['partna', 'fonbnk'])
  provider?: MiniPayRampProvider;

  @IsOptional()
  @IsIn(['USDC', 'USDT', 'cUSD'])
  asset?: MiniPayRampAsset;

  @IsNumber()
  @Min(500)
  @Max(5000000)
  amountNgn!: number;
}

@Controller('celo')
export class CeloController {
  constructor(
    private celo: CeloService,
    private textile: TextileService,
    private agent: CeloAgentService,
  ) {}

  private originFromReq(req: any): string | undefined {
    const host = req?.headers?.host;
    if (!host) return undefined;
    const proto = req.headers?.['x-forwarded-proto'] || req.protocol || 'https';
    return `${proto}://${host}`;
  }

  @Get('status')
  status() {
    return this.celo.statusWithLiquidity();
  }

  @Get('fx/rate')
  fxRate() {
    return this.textile.getLiveRate();
  }

  @Post('fx/quote')
  fxQuote(@Body() d: FxQuoteDto) {
    return this.textile.previewQuote(d.direction, d.amount);
  }

  @Get('usdc/quote')
  usdcQuoteQuery(@Query('amount') amount?: string) {
    const parsed = Number(amount || 1);
    return this.textile.quoteUsdcToNgn(parsed);
  }

  @Post('usdc/quote')
  usdcQuote(@Body() d: UsdcAmountDto) {
    return this.textile.quoteUsdcToNgn(d.amount);
  }

  @UseGuards(JwtAuthGuard, PinGuard)
  @Post('usdc/convert')
  convertUsdc(@Body() d: UsdcAmountDto, @Req() req: any) {
    return this.celo.convertUsdcToNgn(req.user.sub, d.amount);
  }

  @Get('ngn-to-usdc/quote')
  ngnToUsdcQuoteQuery(@Query('amount') amount?: string) {
    const parsed = Number(amount || 1000);
    return this.textile.quoteNgnToUsdc(parsed);
  }

  @Post('ngn-to-usdc/quote')
  ngnToUsdcQuote(@Body() d: NgnAmountDto) {
    return this.textile.quoteNgnToUsdc(d.amount);
  }

  @UseGuards(JwtAuthGuard, PinGuard)
  @Post('ngn-to-usdc/convert')
  convertNgnToUsdc(@Body() d: NgnAmountDto, @Req() req: any) {
    return this.celo.convertNgnToUsdc(req.user.sub, d.amount);
  }

  @Get('agent/status')
  agentStatus(@Req() req: any) {
    return this.agent.getStatus(this.originFromReq(req));
  }

  @UseGuards(JwtAuthGuard)
  @Post('agent/evaluate')
  agentEvaluate() {
    return this.agent.evaluateCorridorAndCircles();
  }

  @UseGuards(JwtAuthGuard, PinGuard)
  @Post('agent/settle')
  agentSettle(@Body() d: CeloWithdrawDto, @Req() req: any) {
    return this.agent.settlePayoutOnChain(req.user.sub, d.toAddress, d.amount);
  }

  @UseGuards(JwtAuthGuard)
  @Get('deposit-address')
  depositAddress(@Req() req: any) {
    return this.celo.getDepositAddress(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Get('transfers')
  transfers(@Req() req: any) {
    return this.celo.transfers(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Post('scan')
  scan(@Req() req: any) {
    return this.celo.scanDepositsForUser(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Post('sweep')
  sweep() {
    return this.celo.sweepDepositsToTreasury();
  }

  @UseGuards(JwtAuthGuard)
  @Get('treasury')
  treasury(@Req() req: any) {
    return this.celo.getTreasurySummary(req.user.sub);
  }

  @UseGuards(JwtAuthGuard, PinGuard)
  @Post('withdraw')
  withdraw(@Body() d: CeloWithdrawDto, @Req() req: any) {
    return this.celo.withdraw(req.user.sub, d.toAddress, d.amount);
  }

  @UseGuards(JwtAuthGuard, PinGuard)
  @Post('crypto/withdraw')
  withdrawCrypto(@Body() d: CryptoWithdrawDto, @Req() req: any) {
    return this.celo.withdrawCrypto(
      req.user.sub,
      d.toAddress,
      d.amount,
      d.routeId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('minipay/status')
  async miniPayStatus(@Req() req: any) {
    const base = getMiniPayRampStatus();
    let depositAddress: string | null = null;
    if (base.depositAddressConfigured) {
      try {
        const res = await this.celo.getDepositAddress(req.user.sub);
        depositAddress = res.address;
      } catch {
        depositAddress = null;
      }
    }
    return {
      ...base,
      depositAddress,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post('minipay/onramp-quote')
  async miniPayQuote(@Body() d: MiniPayRampQuoteDto) {
    try {
      return await fetchMiniPayRampQuote({
        provider: d.provider,
        asset: d.asset || 'USDC',
        amountNgn: d.amountNgn,
      });
    } catch (err: any) {
      throw new BadRequestException(
        err?.message || 'Unable to fetch MiniPay on-ramp quote',
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('minipay/onramp-order')
  async miniPayOrder(@Body() d: MiniPayRampOrderDto, @Req() req: any) {
    const status = getMiniPayRampStatus();
    const provider = d.provider || status.preferredProvider;
    const providerInfo = status.providers.find((p) => p.id === provider);

    if (!providerInfo?.configured) {
      try {
        return await createMiniPayRampOrder({
          provider,
          asset: d.asset || 'USDC',
          amountNgn: d.amountNgn,
          destinationAddress: '0x0000000000000000000000000000000000000000',
          reference: `AJO-MP-${randomUUID().slice(0, 8).toUpperCase()}`,
        });
      } catch (err: any) {
        throw new BadRequestException(
          err?.message || 'On-ramp provider is not configured yet',
        );
      }
    }

    const addrRes = await this.celo.getDepositAddress(req.user.sub);
    const reference = `AJO-MP-${randomUUID().slice(0, 8).toUpperCase()}`;
    try {
      return await createMiniPayRampOrder({
        provider,
        asset: d.asset || 'USDC',
        amountNgn: d.amountNgn,
        destinationAddress: addrRes.address,
        reference,
        customerEmail: typeof req.user?.email === 'string' ? req.user.email : undefined,
      });
    } catch (err: any) {
      throw new BadRequestException(
        err?.message || 'Unable to create bank transfer order',
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('minipay/onramp-order/:orderId')
  async miniPayOrderStatus(@Param('orderId') orderId: string) {
    try {
      return await fetchPartnaOrderStatus(orderId);
    } catch (err: any) {
      throw new BadRequestException(
        err?.message || 'Unable to check Partna order status',
      );
    }
  }

  @Post('webhooks/partna')
  async partnaWebhook(
    @Req() req: any,
    @Headers('x-partna-signature') partnaSig: string | undefined,
    @Headers('x-webhook-signature') genericSig: string | undefined,
  ) {
    const rawBody = Buffer.isBuffer(req?.rawBody)
      ? req.rawBody.toString('utf8')
      : typeof req?.rawBody === 'string'
        ? req.rawBody
        : JSON.stringify(req?.body || {});
    const signature = partnaSig || genericSig;
    const ok = verifyPartnaWebhookSignature(
      rawBody,
      signature,
      process.env.PARTNA_WEBHOOK_SECRET,
    );
    if (!ok) {
      throw new UnauthorizedException('Invalid Partna webhook signature');
    }

    // Trigger deposit scan asynchronously so verified Celo settlement credits the wallet
    void this.celo.scanDeposits().catch(() => {});
    return { received: true };
  }
}
