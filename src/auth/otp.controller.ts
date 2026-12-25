import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { OtpService } from './otp.service';
import { OnboardingAgentService } from './onboarding-agent.service';

@Controller('auth')
export class OtpController {
  constructor(
    private otp: OtpService,
    private onboardingAgent: OnboardingAgentService,
  ) {}

  private extractIp(req: any): string {
    return (
      (typeof req?.ip === 'string' && req.ip) ||
      (typeof req?.socket?.remoteAddress === 'string' && req.socket.remoteAddress) ||
      ''
    );
  }

  @Get('otp-channels')
  otpChannels() {
    return this.otp.getChannelStatus();
  }

  @Post('send-otp')
  sendOtp(
    @Body('email') email?: string,
    @Body('phone') phone?: string,
    @Body('channel') channel?: string,
    @Req() req?: any,
  ) {
    return this.otp.sendOtp(
      { email, phone, channel },
      { clientIp: this.extractIp(req) },
    );
  }

  @Post('verify-otp')
  verifyOtp(
    @Body('code') code: string,
    @Body('email') email?: string,
    @Body('phone') phone?: string,
    @Body('channel') channel?: string,
    @Req() req?: any,
  ) {
    return this.otp.verifyOtp(
      { email, phone, channel },
      code,
      { clientIp: this.extractIp(req) },
    );
  }

  @Post('onboarding-assistant/draft-send')
  draftAndSend(
    @Body('email') email?: string,
    @Body('phone') phone?: string,
    @Body('channel') channel?: string,
    @Body('displayHint') displayHint?: string,
    @Req() req?: any,
  ) {
    return this.onboardingAgent.draftAndSendOtp({
      email,
      phone,
      channel,
      displayHint,
      clientIp: this.extractIp(req),
    });
  }

  @Post('onboarding-assistant/chat')
  chat(
    @Body('message') message: string,
    @Body('channel') channel?: string,
    @Body('email') email?: string,
    @Body('phone') phone?: string,
    @Req() req?: any,
  ) {
    return this.onboardingAgent.chat({
      message,
      channel,
      email,
      phone,
      clientIp: this.extractIp(req),
    });
  }
}
