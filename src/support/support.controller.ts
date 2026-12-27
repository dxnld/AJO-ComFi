import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { SupportService } from './support.service';

@UseGuards(JwtAuthGuard)
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post('chat')
  async chat(
    @Req() req: any,
    @Body() body: { messages?: unknown; initialReference?: unknown },
  ) {
    return this.support.handleChat(req.user.sub, body || {});
  }

  @Get('tickets')
  async listTickets(@Req() req: any) {
    const items = await this.support.listTickets(req.user.sub);
    return { items };
  }

  @Post('tickets')
  async createTicket(
    @Req() req: any,
    @Body()
    body: {
      category?: unknown;
      summary?: unknown;
      transactionReference?: unknown;
      amount?: unknown;
      contact?: unknown;
      transcript?: unknown;
    },
  ) {
    const ticket = await this.support.createTicket(req.user.sub, body || {});
    return { ticket };
  }
}
