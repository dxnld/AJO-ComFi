import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma.service';
import {
  BiometricModality,
  BiometricTokenAuthority,
  ChallengeStore,
  coseKeyToSpki,
  extractAuthDataFromAttestation,
  fromBase64Url,
  parseAuthenticatorData,
  parseClientData,
  randomChallenge,
  resolveRpContext,
  toBase64Url,
  verifyAssertionSignature,
  verifyRpIdHash,
} from './biometric-crypto';

export interface BiometricCredentialRow {
  id: string;
  userId: string;
  credentialId: string;
  publicKeySpki: string;
  algorithm: number;
  signCount: number;
  label: string;
  modality: BiometricModality;
  createdAt: Date;
  lastUsedAt: Date | null;
}

@Injectable()
export class BiometricService implements OnModuleInit {
  private readonly challenges = new ChallengeStore();
  private readonly tokens = new BiometricTokenAuthority(process.env.JWT_SECRET);
  private readonly memoryRows: BiometricCredentialRow[] = [];
  private useMemory = false;
  private tableReady = false;

  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.ensureTable();
  }

  private async ensureTable() {
    if (this.tableReady || this.useMemory) return;
    const rawFn = (this.prisma as any).$executeRawUnsafe;
    if (typeof rawFn !== 'function') {
      this.useMemory = true;
      return;
    }
    try {
      await rawFn.call(
        this.prisma,
        `CREATE TABLE IF NOT EXISTS "BiometricCredential" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "userId" TEXT NOT NULL,
          "credentialId" TEXT NOT NULL UNIQUE,
          "publicKeySpki" TEXT NOT NULL,
          "algorithm" INTEGER NOT NULL,
          "signCount" INTEGER NOT NULL DEFAULT 0,
          "label" TEXT NOT NULL,
          "modality" TEXT NOT NULL DEFAULT 'device',
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "lastUsedAt" TIMESTAMP(3)
        )`,
      );
      await rawFn.call(
        this.prisma,
        `CREATE INDEX IF NOT EXISTS "BiometricCredential_userId_idx" ON "BiometricCredential" ("userId")`,
      );
      this.tableReady = true;
    } catch {
      this.useMemory = true;
    }
  }

  private async listRows(userId: string): Promise<BiometricCredentialRow[]> {
    await this.ensureTable();
    if (this.useMemory) {
      return this.memoryRows
        .filter((r) => r.userId === userId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }
    const rows = await (this.prisma as any).$queryRaw`
      SELECT "id", "userId", "credentialId", "publicKeySpki", "algorithm", "signCount", "label", "modality", "createdAt", "lastUsedAt"
      FROM "BiometricCredential"
      WHERE "userId" = ${userId}
      ORDER BY "createdAt" DESC
    `;
    return (rows || []).map((r: any) => ({
      ...r,
      signCount: Number(r.signCount || 0),
      algorithm: Number(r.algorithm || -7),
      createdAt: new Date(r.createdAt),
      lastUsedAt: r.lastUsedAt ? new Date(r.lastUsedAt) : null,
    }));
  }

  private safePublic(r: BiometricCredentialRow) {
    return {
      id: r.id,
      label: r.label,
      modality: r.modality,
      createdAt: r.createdAt,
      lastUsedAt: r.lastUsedAt,
    };
  }

  async status(userId: string) {
    const rows = await this.listRows(userId);
    return {
      enabled: rows.length > 0,
      credentials: rows.map((r) => this.safePublic(r)),
    };
  }

  async registrationOptions(userId: string, headers: Record<string, any>) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, displayName: true, email: true },
    });
    if (!user) throw new UnauthorizedException('User not found');

    const { rpId } = resolveRpContext(headers);
    const challenge = randomChallenge();
    this.challenges.save(userId, 'register', challenge);

    const existing = await this.listRows(userId);

    return {
      challenge,
      rp: { name: 'AJO ComFi', id: rpId },
      user: {
        id: toBase64Url(Buffer.from(user.id, 'utf8')),
        name: user.email || user.username,
        displayName: user.displayName || user.username,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
      attestation: 'none',
      excludeCredentials: existing.map((c) => ({
        id: c.credentialId,
        type: 'public-key',
      })),
    };
  }

  async verifyRegistration(
    userId: string,
    input: {
      credentialId: string;
      clientDataJSON: string;
      attestationObject: string;
      label?: string;
      modality?: BiometricModality;
    },
    headers: Record<string, any>,
  ) {
    const { rpId, allowedOrigins } = resolveRpContext(headers);

    let clientData;
    try {
      clientData = parseClientData(input.clientDataJSON);
    } catch {
      throw new BadRequestException('Invalid biometric response data');
    }

    if (clientData.type !== 'webauthn.create') {
      throw new BadRequestException('Unexpected biometric ceremony type');
    }
    if (!this.challenges.consume(userId, 'register', clientData.challenge)) {
      throw new BadRequestException('Biometric setup expired. Please try again.');
    }
    if (!allowedOrigins.includes(clientData.origin)) {
      throw new BadRequestException('Biometric setup origin could not be verified');
    }

    let authDataBuf: Buffer;
    let parsedAuth;
    let publicKeySpki: string;
    let algorithm: number;
    try {
      authDataBuf = extractAuthDataFromAttestation(input.attestationObject);
      parsedAuth = parseAuthenticatorData(authDataBuf);
      if (!verifyRpIdHash(parsedAuth.rpIdHash, rpId)) {
        throw new Error('RP ID mismatch');
      }
      if (!parsedAuth.userPresent || !parsedAuth.userVerified) {
        throw new Error('Device verification was not completed');
      }
      if (!parsedAuth.credentialId || !parsedAuth.cosePublicKeyBytes) {
        throw new Error('Missing attested credential');
      }
      const derivedCredId = toBase64Url(parsedAuth.credentialId);
      if (derivedCredId !== input.credentialId) {
        throw new Error('Credential ID mismatch');
      }
      const converted = coseKeyToSpki(parsedAuth.cosePublicKeyBytes);
      publicKeySpki = converted.spkiBase64;
      algorithm = converted.algorithm;
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Could not verify biometric credential');
    }

    const modality: BiometricModality =
      input.modality === 'face' || input.modality === 'fingerprint'
        ? input.modality
        : 'device';
    const cleanLabel = (
      input.label ||
      (modality === 'face'
        ? 'Face ID'
        : modality === 'fingerprint'
          ? 'Fingerprint'
          : 'This device')
    )
      .trim()
      .slice(0, 40);

    await this.ensureTable();
    const id = randomUUID();
    const now = new Date();
    if (this.useMemory) {
      if (this.memoryRows.some((r) => r.credentialId === input.credentialId)) {
        throw new BadRequestException('This biometric method is already registered.');
      }
      this.memoryRows.push({
        id,
        userId,
        credentialId: input.credentialId,
        publicKeySpki,
        algorithm,
        signCount: parsedAuth.signCount,
        label: cleanLabel,
        modality,
        createdAt: now,
        lastUsedAt: null,
      });
    } else {
      const existingCred = await (this.prisma as any).$queryRaw`
        SELECT "id" FROM "BiometricCredential"
        WHERE "credentialId" = ${input.credentialId}
        LIMIT 1
      `;
      if (Array.isArray(existingCred) && existingCred.length > 0) {
        throw new BadRequestException('This biometric method is already registered.');
      }
      await (this.prisma as any).$executeRaw`
        INSERT INTO "BiometricCredential"
          ("id", "userId", "credentialId", "publicKeySpki", "algorithm", "signCount", "label", "modality", "createdAt")
        VALUES
          (${id}, ${userId}, ${input.credentialId}, ${publicKeySpki}, ${algorithm}, ${parsedAuth.signCount}, ${cleanLabel}, ${modality}, ${now})
      `;
    }

    return this.status(userId);
  }

  async verificationOptions(userId: string, headers: Record<string, any>) {
    const rows = await this.listRows(userId);
    if (rows.length === 0) {
      throw new BadRequestException('No biometric verification method is set up yet.');
    }
    const { rpId } = resolveRpContext(headers);
    const challenge = randomChallenge();
    this.challenges.save(userId, 'verify', challenge);

    return {
      challenge,
      rpId,
      timeout: 60000,
      userVerification: 'required',
      allowCredentials: rows.map((r) => ({
        id: r.credentialId,
        type: 'public-key',
      })),
    };
  }

  async verifyAssertion(
    userId: string,
    input: {
      credentialId: string;
      clientDataJSON: string;
      authenticatorData: string;
      signature: string;
    },
    headers: Record<string, any>,
  ) {
    const { rpId, allowedOrigins } = resolveRpContext(headers);
    const rows = await this.listRows(userId);
    const cred = rows.find((r) => r.credentialId === input.credentialId);
    if (!cred) {
      throw new UnauthorizedException('Biometric credential not recognized for this account.');
    }

    let clientData;
    try {
      clientData = parseClientData(input.clientDataJSON);
    } catch {
      throw new UnauthorizedException('Invalid biometric verification response.');
    }

    if (clientData.type !== 'webauthn.get') {
      throw new UnauthorizedException('Unexpected biometric verification type.');
    }
    if (!this.challenges.consume(userId, 'verify', clientData.challenge)) {
      throw new UnauthorizedException('Biometric verification expired. Try again.');
    }
    if (!allowedOrigins.includes(clientData.origin)) {
      throw new UnauthorizedException('Biometric verification origin mismatch.');
    }

    const authDataBuf = fromBase64Url(input.authenticatorData);
    const clientDataBuf = fromBase64Url(input.clientDataJSON);
    const signatureBuf = fromBase64Url(input.signature);
    const parsedAuth = parseAuthenticatorData(authDataBuf);

    if (!verifyRpIdHash(parsedAuth.rpIdHash, rpId)) {
      throw new UnauthorizedException('Biometric verification domain mismatch.');
    }
    if (!parsedAuth.userPresent || !parsedAuth.userVerified) {
      throw new UnauthorizedException('Biometric verification was not confirmed.');
    }

    const ok = verifyAssertionSignature({
      publicKeySpkiBase64: cred.publicKeySpki,
      algorithm: cred.algorithm,
      authData: authDataBuf,
      clientDataJSON: clientDataBuf,
      signature: signatureBuf,
    });
    if (!ok) {
      throw new UnauthorizedException('Biometric signature verification failed.');
    }

    if (cred.signCount > 0 && parsedAuth.signCount <= cred.signCount) {
      throw new UnauthorizedException('Biometric authenticator counter check failed.');
    }

    const now = new Date();
    await this.ensureTable();
    if (this.useMemory) {
      cred.signCount = Math.max(cred.signCount, parsedAuth.signCount);
      cred.lastUsedAt = now;
    } else {
      await (this.prisma as any).$executeRaw`
        UPDATE "BiometricCredential"
        SET "signCount" = ${Math.max(cred.signCount, parsedAuth.signCount)},
            "lastUsedAt" = ${now}
        WHERE "id" = ${cred.id} AND "userId" = ${userId}
      `;
    }

    const biometricToken = this.tokens.issue(userId);
    return { verified: true, biometricToken, label: cred.label, modality: cred.modality };
  }

  consumePaymentToken(token: string, userId: string): boolean {
    return this.tokens.consume(token, userId);
  }

  async remove(userId: string, credentialRowId: string) {
    await this.ensureTable();
    if (this.useMemory) {
      const idx = this.memoryRows.findIndex(
        (r) => r.id === credentialRowId && r.userId === userId,
      );
      if (idx === -1) throw new NotFoundException('Biometric method not found');
      this.memoryRows.splice(idx, 1);
      return this.status(userId);
    }
    await (this.prisma as any).$executeRaw`
      DELETE FROM "BiometricCredential"
      WHERE "id" = ${credentialRowId} AND "userId" = ${userId}
    `;
    return this.status(userId);
  }
}
