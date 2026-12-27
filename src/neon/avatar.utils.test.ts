import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AVATAR_MAX_BYTES,
  avatarObjectKey,
  detectAvatarMime,
  validateAndDecodeAvatar,
} from './avatar.utils';

const JPEG_SAMPLE = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
]);
const PNG_SAMPLE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
]);
const WEBP_SAMPLE = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);

test('detectAvatarMime recognizes JPEG, PNG, and WebP magic bytes', () => {
  assert.equal(detectAvatarMime(JPEG_SAMPLE), 'image/jpeg');
  assert.equal(detectAvatarMime(PNG_SAMPLE), 'image/png');
  assert.equal(detectAvatarMime(WEBP_SAMPLE), 'image/webp');
  assert.equal(detectAvatarMime(Buffer.from('<svg></svg>', 'utf8')), null);
  assert.equal(detectAvatarMime(Buffer.from('hello', 'utf8')), null);
});

test('validateAndDecodeAvatar accepts valid data URLs and derives MIME from bytes', () => {
  const png = validateAndDecodeAvatar(
    `data:image/png;base64,${PNG_SAMPLE.toString('base64')}`,
  );
  assert.equal(png.contentType, 'image/png');
  assert.equal(png.extension, 'png');
  assert.deepEqual(png.buffer, PNG_SAMPLE);

  const jpeg = validateAndDecodeAvatar(JPEG_SAMPLE.toString('base64'));
  assert.equal(jpeg.contentType, 'image/jpeg');
  assert.equal(jpeg.extension, 'jpg');

  const webp = validateAndDecodeAvatar(
    `data:image/webp;base64,${WEBP_SAMPLE.toString('base64')}`,
  );
  assert.equal(webp.contentType, 'image/webp');
  assert.equal(webp.extension, 'webp');
});

test('validateAndDecodeAvatar rejects SVG, HTML, spoofed MIME, and oversized uploads', () => {
  assert.throws(
    () =>
      validateAndDecodeAvatar(
        `data:image/svg+xml;base64,${Buffer.from('<svg onload=alert(1)>').toString('base64')}`,
      ),
    /Only JPEG, PNG, and WebP/,
  );

  // Spoofed image/png header wrapping HTML bytes
  assert.throws(
    () =>
      validateAndDecodeAvatar(
        `data:image/png;base64,${Buffer.from('<html><script>alert(1)</script></html>').toString('base64')}`,
      ),
    /Only valid JPEG, PNG, or WebP/,
  );

  // Oversized image > 2MB
  const big = Buffer.concat([JPEG_SAMPLE, Buffer.alloc(AVATAR_MAX_BYTES + 100)]);
  assert.throws(
    () => validateAndDecodeAvatar(big.toString('base64')),
    /2MB or smaller/,
  );

  assert.throws(() => validateAndDecodeAvatar(''), /required/);
  assert.throws(() => validateAndDecodeAvatar('not-base64!!!'), /Invalid base64/);
});

test('avatarObjectKey scopes strictly to valid user IDs', () => {
  assert.equal(avatarObjectKey('user_123-abc'), 'users/user_123-abc/profile-avatar');
  assert.throws(() => avatarObjectKey('../other'), /Invalid user identifier/);
  assert.throws(() => avatarObjectKey('user/123'), /Invalid user identifier/);
  assert.throws(() => avatarObjectKey(''), /Invalid user identifier/);
});
