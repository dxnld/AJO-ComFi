import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ScoreService, SCORE_EVENTS } from '../score.service';
import { PrismaService } from '../prisma.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { isAgentAdminEmail } from '../bee-agents/bee-agent.rules';

@UseGuards(JwtAuthGuard)
@Controller('ajo-score')
export class AjoScoreController {
  constructor(
    private score: ScoreService,
    private prisma: PrismaService,
  ) {}

  @Get('me')
  async me(@Req() req: any) {
    const userId = req.user.sub;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { ajoScore: true },
    });
    const events = await this.prisma.scoreEvent.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return {
      ajoScore: user?.ajoScore ?? 500,
      events,
      weights: SCORE_EVENTS,
    };
  }

  @Post(':userId/:event')
  async applyScore(
    @Param('userId') userId: string,
    @Param('event') event: string,
    @Req() req: any,
  ) {
    const caller = await this.prisma.user.findUnique({
      where: { id: req.user?.sub },
      select: { email: true },
    });
    if (!caller || !isAgentAdminEmail(caller.email)) {
      throw new ForbiddenException(
        'Scores are computed strictly from verified platform events and cannot be self-assigned.',
      );
    }
    return this.score.apply(userId, event);
  }
}