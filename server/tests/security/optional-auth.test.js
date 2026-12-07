const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../../src/app');
const User = require('../../src/models/User');
const Post = require('../../src/models/Post');
const env = require('../../src/config/env');
const { optionalAuth } = require('../../src/middleware/auth');
const { generateAccessToken } = require('../../src/utils/jwt');
const { ROLES, USER_STATUS } = require('../../src/constants/roles');

describe('Optional authentication security boundary', () => {
  let owner, reader, admin, scheduled, published;
  const sign = (claims, expiresIn = '5m') => jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256', issuer: 'devlog-api', audience: 'devlog-client', expiresIn,
  });

  beforeEach(async () => {
    [owner, reader, admin] = await User.create([
      { username: 'optional_owner', email: 'owner@example.invalid', password: 'Password123!', role: ROLES.USER },
      { username: 'optional_reader', email: 'reader@example.invalid', password: 'Password123!', role: ROLES.USER },
      { username: 'optional_admin', email: 'admin@example.invalid', password: 'Password123!', role: ROLES.ADMIN },
    ]);
    [scheduled, published] = await Post.create([
      { title: 'Private scheduled post', slug: 'private-scheduled-post', content: 'This content must remain private before publication.', author: owner._id, status: 'scheduled', scheduledAt: new Date(Date.now() + 3600000), publishedAt: null },
      { title: 'Public article', slug: 'public-article', content: 'This article is available to anonymous readers.', author: owner._id },
    ]);
  });

  test('missing credentials allow public reading but never scheduled content or protected mutations', async () => {
    expect((await request(app).get('/api/v1/posts/' + published.slug)).status).toBe(200);
    expect((await request(app).get('/api/v1/posts/' + scheduled.slug)).status).toBe(404);
    expect((await request(app).patch('/api/v1/posts/' + published._id).send({ title: 'Unauthorized edit' })).status).toBe(401);
  });

  test('a valid owner or administrator token permits the scheduled article', async () => {
    for (const user of [owner, admin]) {
      const response = await request(app).get('/api/v1/posts/' + scheduled.slug).set('Authorization', 'Bearer ' + generateAccessToken(user));
      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe('scheduled');
    }
    const cookie = await request(app).get('/api/v1/posts/' + scheduled.slug).set('Cookie', 'accessToken=' + generateAccessToken(owner));
    expect(cookie.status).toBe(200);
  });

  test('valid unrelated user and untrusted role claims do not grant private access', async () => {
    for (const token of [generateAccessToken(reader), sign({ sub: String(reader._id), role: ROLES.ADMIN })]) {
      const response = await request(app).get('/api/v1/posts/' + scheduled.slug).set('Authorization', 'Bearer ' + token);
      expect(response.status).toBe(404);
    }
  });

  test('malformed, forged, expired and invalid subject tokens remain anonymous', async () => {
    const valid = generateAccessToken(owner);
    const signature = valid.split('.')[2];
    const forged = valid.slice(0, valid.lastIndexOf('.') + 1) + (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
    const tokens = ['malformed', forged, sign({ sub: String(owner._id) }, '-1s'), sign({ sub: 'not-an-object-id' }), sign({ sub: String(new mongoose.Types.ObjectId()) })];
    for (const token of tokens) {
      const publicResponse = await request(app).get('/api/v1/posts/' + published.slug).set('Authorization', 'Bearer ' + token);
      expect(publicResponse.status).toBe(200);
      const privateResponse = await request(app).get('/api/v1/posts/' + scheduled.slug).set('Authorization', 'Bearer ' + token);
      expect(privateResponse.status).toBe(404);
    }
  });

  test('deactivated owners and administrators cannot use previously issued credentials', async () => {
    for (const user of [owner, admin]) {
      const token = generateAccessToken(user);
      await User.updateOne({ _id: user._id }, { status: USER_STATUS.DEACTIVATED });
      const response = await request(app).get('/api/v1/posts/' + scheduled.slug).set('Authorization', 'Bearer ' + token);
      expect(response.status).toBe(404);
    }
  });

  test('missing credentials clear any prior request identity and invoke next once', async () => {
    const req = { headers: {}, user: admin };
    const next = vi.fn();
    await optionalAuth(req, {}, next);
    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  test('database failures do not establish identity or continue anonymously', async () => {
    const failure = new Error('Fixture database unavailable');
    const spy = vi.spyOn(User, 'findById').mockRejectedValueOnce(failure);
    try {
      const req = { headers: { authorization: 'Bearer ' + generateAccessToken(owner) }, user: admin };
      const next = vi.fn();
      await optionalAuth(req, {}, next);
      expect(req.user).toBeUndefined();
      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith(failure);
    } finally { spy.mockRestore(); }
  });
});
