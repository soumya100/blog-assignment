const env = require('../../src/config/env');
const { registerSchema, updateProfileSchema } = require('../../src/validators/authValidator');
const { createPostSchema, updatePostSchema } = require('../../src/validators/postValidator');
const { createCommentSchema } = require('../../src/validators/commentValidator');

describe('Zod Validation Schemas Unit Tests', () => {
  describe('Registration Validator', () => {
    test('passes on strong password and valid inputs', () => {
      const valid = {
        username: 'valid_user1',
        email: 'test@example.com',
        password: 'ValidPassword123!',
      };
      const result = registerSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    test('fails on weak passwords without special char or uppercase', () => {
      const weak = {
        username: 'user1',
        email: 'test@example.com',
        password: 'weakpassword',
      };
      const result = registerSchema.safeParse(weak);
      expect(result.success).toBe(false);
    });

    test('fails on invalid username with spaces or special characters', () => {
      const invalid = {
        username: 'bad user name!',
        email: 'test@example.com',
        password: 'ValidPassword123!',
      };
      const result = registerSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });
  });

  describe('Post Validator', () => {
    test('validates post title and content length limits', () => {
      const valid = {
        title: 'Valid Post Title',
        content: 'This is sufficiently long content for a blog post.',
        tags: ['tech', 'node'],
      };
      expect(createPostSchema.safeParse(valid).success).toBe(true);

      const tooShort = {
        title: 'Hi',
        content: 'Short',
      };
      expect(createPostSchema.safeParse(tooShort).success).toBe(false);
    });
  });

  describe('Comment Validator', () => {
    test('rejects empty comment', () => {
      const empty = { content: '   ' };
      expect(createCommentSchema.safeParse({ content: '' }).success).toBe(false);
      expect(createCommentSchema.safeParse(empty).success).toBe(false);
    });

    test('accepts valid comment', () => {
      const valid = { content: 'Great article, thanks for sharing!' };
      expect(createCommentSchema.safeParse(valid).success).toBe(true);
    });
  });
  
  describe('Payload size boundaries', () => {
    test('rejects oversized article bodies on create and update', () => {
      expect(createPostSchema.safeParse({ title: 'Large article', content: 'x'.repeat(200001) }).success).toBe(false);
      expect(updatePostSchema.safeParse({ content: 'x'.repeat(200001) }).success).toBe(false);
    });

    test('rejects inline avatar data and untrusted avatar hosts', () => {
      expect(updateProfileSchema.safeParse({ avatar: 'data:image/png;base64,' + 'a'.repeat(1000) }).success).toBe(false);
      const originalCloud = env.CLOUDINARY_CLOUD_NAME;
      try {
        env.CLOUDINARY_CLOUD_NAME = 'fixture-cloud';
        expect(updateProfileSchema.safeParse({ avatar: 'https://res.cloudinary.com/fixture-cloud/image/upload/avatar.png' }).success).toBe(true);
        expect(updateProfileSchema.safeParse({ avatar: 'https://res.cloudinary.com/other-cloud/image/upload/avatar.png' }).success).toBe(false);
        expect(updateProfileSchema.safeParse({ coverPhoto: 'https://res.cloudinary.com/fixture-cloud/image/upload/banner.png' }).success).toBe(true);
        expect(updateProfileSchema.safeParse({ coverPhoto: 'https://res.cloudinary.com/other-cloud/image/upload/banner.png' }).success).toBe(false);
        expect(updateProfileSchema.safeParse({ avatar: 'https://lh3.googleusercontent.com/a/fixture=s96-c' }).success).toBe(true);
      } finally { env.CLOUDINARY_CLOUD_NAME = originalCloud; }
      expect(updateProfileSchema.safeParse({ avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=CyberBot' }).success).toBe(true);
      expect(updateProfileSchema.safeParse({ avatar: '/uploads/avatar.png' }).success).toBe(true);
      expect(updateProfileSchema.safeParse({ avatar: 'https://attacker.example/tracker.png' }).success).toBe(false);
      expect(updateProfileSchema.safeParse({ avatar: 'https://user:pass@res.cloudinary.com/demo/avatar.png' }).success).toBe(false);
      expect(updateProfileSchema.safeParse({ avatar: '/uploads/../../secret.png' }).success).toBe(false);
    });
  });

});
