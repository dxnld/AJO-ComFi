import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtAuthGuard } from './jwt.guard';
import { PinGuard } from '../pin.guard';
import { BiometricService } from './biometric.service';
import type { BiometricModality } from './biometric-crypto';

class RegisterVerifyDto {
  @IsString()
  @MinLength(8)
  @MaxLength(1024)
  credentialId!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(4096)
  clientDataJSON!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(16384)
  attestationObject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  label?: string;

  @IsOptional()
  @IsIn(['fingerprint', 'face', 'device'])
  modality?: BiometricModality;
}

class VerifyAssertionDto {
  @IsString()
  @MinLength(8)
  @MaxLength(1024)
  credentialId!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(4096)
  clientDataJSON!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(4096)
  authenticatorData!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(2048)
  signature!: string;
}

@UseGuards(JwtAuthGuard)
@Controller('auth/biometrics')
export class BiometricController {
  constructor(private biometrics: BiometricService) {}

  @Get('status')
  status(@Req() req: any) {
    return this.biometrics.status(req.user.sub);
  }

  @UseGuards(PinGuard)
  @Post('register/options')
  registrationOptions(@Req() req: any) {
    return this.biometrics.registrationOptions(req.user.sub, req.headers);
  }

  @Post('register/verify')
  registerVerify(@Body() d: RegisterVerifyDto, @Req() req: any) {
    return this.biometrics.verifyRegistration(req.user.sub, d, req.headers);
  }

  @Post('verify/options')
  verifyOptions(@Req() req: any) {
    return this.biometrics.verificationOptions(req.user.sub, req.headers);
  }

  @Post('verify')
  verify(@Body() d: VerifyAssertionDto, @Req() req: any) {
    return this.biometrics.verifyAssertion(req.user.sub, d, req.headers);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    return this.biometrics.remove(req.user.sub, id);
  }
}
