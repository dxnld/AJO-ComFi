import { BadRequestException } from '@nestjs/common';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_OBJECT_SUFFIX = 'profile-avatar';

export type AllowedAvatarMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ValidatedAvatar {
  buffer: Buffer;
  contentType: AllowedAvatarMime;
  extension: 'jpg' | 'png' | 'webp';
}

export function avatarObjectKey(userId: string): string {
  const safeId = String(userId || '').trim();
  if (!safeId || !/^[a-zA-Z0-9_-]+$/.test(safeId)) {
    throw new BadRequestException('Invalid user identifier for avatar');
  }
  return `users/${safeId}/${AVATAR_OBJECT_SUFFIX}`;
}

export function detectAvatarMime(buffer: Buffer): AllowedAvatarMime | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function validateAndDecodeAvatar(rawInput: string): ValidatedAvatar {
  if (!rawInput || typeof rawInput !== 'string') {
    throw new BadRequestException('Profile image data is required');
  }

  const trimmed = rawInput.trim();
  let base64Payload = trimmed;

  if (trimmed.startsWith('data:')) {
    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) {
      throw new BadRequestException('Invalid image data format');
    }
    const declaredMime = match[1].trim().toLowerCase();
    if (
      declaredMime !== 'image/jpeg' &&
      declaredMime !== 'image/jpg' &&
      declaredMime !== 'image/png' &&
      declaredMime !== 'image/webp'
    ) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP profile photos are supported',
      );
    }
    base64Payload = match[2].trim();
  }

  const cleaned = base64Payload.replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new BadRequestException('Invalid base64 image data');
  }

  // Reject oversized payloads before allocating huge buffers
  const estimatedBytes = Math.floor((cleaned.length * 3) / 4);
  if (estimatedBytes > AVATAR_MAX_BYTES + 1024) {
    throw new BadRequestException('Profile photo must be 2MB or smaller');
  }

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0) {
    throw new BadRequestException('Profile photo cannot be empty');
  }
  if (buffer.length > AVATAR_MAX_BYTES) {
    throw new BadRequestException('Profile photo must be 2MB or smaller');
  }

  const detectedMime = detectAvatarMime(buffer);
  if (!detectedMime) {
    throw new BadRequestException(
      'Only valid JPEG, PNG, or WebP images are allowed',
    );
  }

  const extension: 'jpg' | 'png' | 'webp' =
    detectedMime === 'image/jpeg'
      ? 'jpg'
      : detectedMime === 'image/png'
        ? 'png'
        : 'webp';

  return {
    buffer,
    contentType: detectedMime,
    extension,
  };
}
