const { assist } = require('../../src/controllers/aiController');
const env = require('../../src/config/env');

describe('AI editorial generation', () => {
  let original;
  let response;
  let next;
  beforeEach(() => {
    original = { AI_API_KEY: env.AI_API_KEY, AI_BASE_URL: env.AI_BASE_URL, AI_MODEL: env.AI_MODEL };
    Object.assign(env, { AI_API_KEY: 'test-only-placeholder', AI_BASE_URL: 'https://example.invalid/v1', AI_MODEL: 'test-model' });
    response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    next = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: '## Draft article' } }] }) }));
  });

  afterEach(() => {
    Object.assign(env, original);
    vi.unstubAllGlobals();
  });

  test('generates from a brief without requiring an existing article', async () => {
    await assist({ body: { action: 'generate', prompt: 'Explain React rendering performance.' } }, response, next);
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: { output: '## Draft article', model: 'test-model' } }));
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://example.invalid/v1/chat/completions');
    expect(options.redirect).toBe('error');
    expect(JSON.parse(options.body).messages[1].content).toContain('WRITING BRIEF:\nExplain React rendering performance.');
    expect(next).not.toHaveBeenCalled();
  });

  test.each([
    { action: 'generate', prompt: 'short' },
    { action: 'generate', prompt: 'a'.repeat(4001) },
    { action: 'generate', content: 'Existing article but missing brief.' },
    { action: 'improve', content: '' },
    { action: ['generate'], prompt: 'Valid writing brief' },
    { action: 'translate', content: 'A valid original article.', targetLanguage: '' },
  ])('rejects invalid action-specific input: %j', async (body) => {
    await assist({ body }, response, next);
    expect(response.status).toHaveBeenCalledWith(400);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('preserves the existing improve action contract', async () => {
    await assist({ body: { action: 'improve', content: 'Existing article text.' } }, response, next);
    expect(response.status).toHaveBeenCalledWith(200);
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).messages[1].content).toContain('ARTICLE CONTENT:\nExisting article text.');
  });

  test('handles provider timeout explicitly', async () => {
    global.fetch.mockRejectedValueOnce(Object.assign(new Error('Timeout'), { name: 'TimeoutError' }));
    await assist({ body: { action: 'generate', prompt: 'A detailed writing brief.' } }, response, next);
    expect(response.status).toHaveBeenCalledWith(504);
  });
});
