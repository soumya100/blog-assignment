const { z } = require('zod');
const { isAllowedProfileCover } = require('../utils/publicUser');

const registerSchema = z.object({
  username: z
    .string({ required_error: 'Username is required' })
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(100, 'Email cannot exceed 100 characters'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^a-zA-Z0-9]/, 'Password must contain at least one special character'),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required'),
});

const oauthDevSchema = z.object({
  provider: z.enum(['google', 'facebook']),
  email: z.string().trim().toLowerCase().email(),
  name: z.string().min(1),
  avatar: z.string().optional(),
});

const forgotPasswordSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
});

const resetPasswordSchema = z.object({
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^a-zA-Z0-9]/, 'Password must contain at least one special character'),
});

const verifyOtpSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  otp: z
    .string({ required_error: 'OTP code is required' })
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code'),
});

const updateProfileSchema = z.object({
  coverPhoto: z.string().trim().max(500).refine(isAllowedProfileCover, 'Choose an uploaded profile cover image').optional(),
  displayName: z.string().trim().max(80).optional(),
  headline: z.string().trim().max(120).optional(),
  location: z.string().trim().max(100).optional(),
  website: z.string().trim().max(300).refine(value => {
    if (!value) return true;
    try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }
    catch { return false; }
  }, 'Enter a valid HTTPS website URL').optional(),
  bio: z.string().max(250, 'Bio cannot exceed 250 characters').optional().nullable(),
  avatar: z.string().max(500, 'Avatar URL cannot exceed 500 characters').refine((value) => {
    if (!value) return true;
    if (/^\/uploads\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp|gif)$/i.test(value)) return true;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && ['res.cloudinary.com', 'api.dicebear.com'].includes(url.hostname.toLowerCase()) && !url.username && !url.password;
    } catch (_) {
      return false;
    }
  }, 'Avatar must be an HTTPS URL or local upload path').optional().nullable(),
});

module.exports = {
  registerSchema,
  loginSchema,
  oauthDevSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyOtpSchema,
  updateProfileSchema,
};
