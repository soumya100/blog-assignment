const nodemailer = require('nodemailer');
const env = require('../../src/config/env');
const { getTransporter, resetTransporter } = require('../../src/utils/emailService');

describe('SMTP transport selection', () => {
  const keys = ['NODE_ENV', 'EMAIL_USER', 'EMAIL_PASS', 'SMTP_USER', 'SMTP_PASS', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_SERVICE'];
  let original;
  let createTransport;

  beforeEach(() => {
    original = Object.fromEntries(keys.map(key => [key, env[key]]));
    Object.assign(env, {
      NODE_ENV: 'production',
      EMAIL_USER: '',
      EMAIL_PASS: 'synthetic test value',
      SMTP_USER: '',
      SMTP_PASS: '',
      SMTP_HOST: '',
      SMTP_PORT: 587,
      SMTP_SECURE: false,
      SMTP_SERVICE: '',
    });
    resetTransporter();
    createTransport = vi.spyOn(nodemailer, 'createTransport').mockReturnValue({});
  });

  afterEach(() => {
    resetTransporter();
    createTransport.mockRestore();
    Object.assign(env, original);
  });

  it('selects the Gmail service for an exact case-insensitive Gmail mailbox domain', async () => {
    env.EMAIL_USER = 'fixture@GMAIL.COM';
    await getTransporter();
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ service: 'gmail' }));
  });

  it.each(['fixture@gmail.com.example.invalid', 'fixture@notgmail.com', 'fixture@gmail.com@other.invalid', '@gmail.com'])(
    'does not infer the Gmail service from %s',
    async (address) => {
      env.EMAIL_USER = address;
      await expect(getTransporter()).rejects.toThrow(/SMTP credentials are not configured/);
      expect(createTransport).not.toHaveBeenCalled();
    }
  );

  it('preserves explicitly configured SMTP hosts without inferring a Gmail service', async () => {
    env.EMAIL_USER = 'fixture@gmail.com';
    env.SMTP_HOST = 'smtp.example.invalid';
    await getTransporter();
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.example.invalid', port: 587, secure: false,
    }));
    expect(createTransport.mock.calls[0][0]).not.toHaveProperty('service');
  });

  it('preserves an explicit Gmail service selection for a custom mailbox domain', async () => {
    env.EMAIL_USER = 'fixture@example.invalid';
    env.SMTP_SERVICE = 'gmail';
    await getTransporter();
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ service: 'gmail' }));
  });
});
