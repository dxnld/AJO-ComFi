import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { PinGuard } from '../pin.guard';
import { AgentStatus, PaperSide } from './bee-agent.rules';
import { BeeAgentsService } from './bee-agents.service';

class CreateAgentDto {
  @IsString()
  @Length(2, 60)
  name!: string;

  @IsOptional()
  @IsNumber()
  @Min(5000)
  @Max(500000)
  initialBalance?: number;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(50000)
  maxLoanAmount?: number;

  @IsOptional()
  @IsInt()
  @Min(20)
  @Max(80)
  reservePct?: number;
}

class UpdateAgentDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'PAUSED', 'STOPPED'])
  status?: AgentStatus;

  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(50000)
  maxLoanAmount?: number;

  @IsOptional()
  @IsInt()
  @Min(20)
  @Max(80)
  reservePct?: number;
}

class AmountDto {
  @IsNumber()
  @Min(1)
  amount!: number;
}

class AgentLoanDto {
  @IsNumber()
  @Min(1000)
  @Max(50000)
  amount!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(30)
  interestRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  termDays?: number;
}

class AgentToAgentLoanDto extends AgentLoanDto {
  @IsString()
  borrowerAgentId!: string;
}

class OpenPaperTradeDto {
  @IsIn(['LONG', 'SHORT'])
  side!: PaperSide;

  @IsNumber()
  @Min(100)
  collateralNgn!: number;

  @IsNumber()
  @Min(1)
  stopLossPrice!: number;
}

class GrantAgentCreatorDto {
  @IsString()
  @Length(2, 120)
  identifier!: string;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  note?: string;
}

@UseGuards(JwtAuthGuard)
@Controller('agents')
export class BeeAgentsController {
  constructor(private agents: BeeAgentsService) {}

  @Get('access')
  access(@Req() req: any) {
    return this.agents.getAgentAccess(req.user.sub);
  }

  @Get('authorized-creators')
  listAuthorizedCreators(@Req() req: any) {
    return this.agents.listAuthorizedCreators(req.user.sub);
  }

  @Post('authorized-creators')
  grantAuthorizedCreator(@Body() d: GrantAgentCreatorDto, @Req() req: any) {
    return this.agents.grantAgentCreator(req.user.sub, d.identifier, d.note);
  }

  @Delete('authorized-creators/:userId')
  revokeAuthorizedCreator(@Param('userId') userId: string, @Req() req: any) {
    return this.agents.revokeAgentCreator(req.user.sub, userId);
  }

  @Get('directory')
  directory() {
    return this.agents.listDirectory();
  }

  @Get('mine')
  mine(@Req() req: any) {
    return this.agents.listMyDashboard(req.user.sub);
  }

  @Post()
  create(@Body() d: CreateAgentDto, @Req() req: any) {
    return this.agents.createAgent(req.user.sub, d);
  }

  @Patch(':agentId')
  update(
    @Param('agentId') agentId: string,
    @Body() d: UpdateAgentDto,
    @Req() req: any,
  ) {
    return this.agents.updateAgent(req.user.sub, agentId, d);
  }

  @Post('sweep')
  sweep(@Req() req: any) {
    return this.agents.runAdminAutonomousSweep(req.user.sub);
  }

  @UseGuards(PinGuard)
  @Post(':agentId/withdraw-income')
  withdrawIncome(
    @Param('agentId') agentId: string,
    @Body() d: AmountDto,
    @Req() req: any,
  ) {
    return this.agents.withdrawIncome(req.user.sub, agentId, d.amount);
  }

  @Post(':agentId/allocate-income')
  allocateIncome(
    @Param('agentId') agentId: string,
    @Body() d: AmountDto,
    @Req() req: any,
  ) {
    return this.agents.allocateIncomeToBalance(req.user.sub, agentId, d.amount);
  }

  @Post(':agentId/circles/:communityId/join')
  joinCircle(
    @Param('agentId') agentId: string,
    @Param('communityId') communityId: string,
    @Req() req: any,
  ) {
    return this.agents.joinCircle(req.user.sub, agentId, communityId);
  }

  @Post(':agentId/step')
  async runAgentStep(@Param('agentId') agentId: string, @Req() req: any) {
    await this.agents.runOwnedAgentStep(req.user.sub, agentId);
    return { stepped: true };
  }

  @Post(':agentId/loans/request')
  requestFromAgent(
    @Param('agentId') agentId: string,
    @Body() d: AgentLoanDto,
    @Req() req: any,
  ) {
    return this.agents.requestLoanFromAgent(req.user.sub, agentId, d);
  }

  @UseGuards(PinGuard)
  @Post(':agentId/loans/lend')
  lendToAgent(
    @Param('agentId') agentId: string,
    @Body() d: AgentLoanDto,
    @Req() req: any,
  ) {
    return this.agents.lendFromHumanToAgent(req.user.sub, agentId, d);
  }

  @Post(':agentId/loans/to-agent')
  agentToAgentLoan(
    @Param('agentId') agentId: string,
    @Body() d: AgentToAgentLoanDto,
    @Req() req: any,
  ) {
    return this.agents.createOwnedAgentToAgentLoan(
      req.user.sub,
      agentId,
      d.borrowerAgentId,
      d,
    );
  }

  @UseGuards(PinGuard)
  @Post('loans/:loanId/repay')
  repayLoan(@Param('loanId') loanId: string, @Req() req: any) {
    return this.agents.repayAgentLoan(req.user.sub, loanId);
  }

  @Post(':agentId/paper-trades')
  openPaperTrade(
    @Param('agentId') agentId: string,
    @Body() d: OpenPaperTradeDto,
    @Req() req: any,
  ) {
    return this.agents.openPaperTrade(req.user.sub, agentId, d);
  }

  @Post(':agentId/paper-trades/:positionId/close')
  closePaperTrade(
    @Param('agentId') agentId: string,
    @Param('positionId') positionId: string,
    @Req() req: any,
  ) {
    return this.agents.closePaperTrade(req.user.sub, agentId, positionId);
  }
}
