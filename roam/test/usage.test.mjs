import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const json = async file => JSON.parse(await readFile(file, 'utf8'));
test('Git install points to the versioned Roam plugin', async () => {
  const root = await json('../package.json');
  assert.deepEqual(root.chord.plugins, ['./roam']);
  const manifest = await json('../roam/plugin.json');
  assert.equal(manifest.name, 'mourey.subscriptions-quota');
  assert.equal(manifest.version, root.version);
  assert.equal(manifest.version, (await json('package.json')).version);
  assert.ok((await readFile('CHANGELOG.md', 'utf8')).includes(`## [${manifest.version}]`));
});

test('quota bundle handles missing login, both windows and expired login', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'codex-test-'));
  const prev = process.env.PI_CODING_AGENT_DIR;
  process.env.PI_CODING_AGENT_DIR = dir;
  t.after(async () => {
    if (prev === undefined) delete process.env.PI_CODING_AGENT_DIR;
    else process.env.PI_CODING_AGENT_DIR = prev;
    await rm(dir, { recursive: true, force: true });
  });
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({rate_limit: {
    primary_window: {used_percent: 28, reset_at: 2000000000000},
    secondary_window: {used_percent: 81, reset_after_seconds: 900}
  }}));
  const { readUsage } = await import('../quota.js');
  assert.match(JSON.parse(await readUsage()).error, /Reconnecte/);
  assert.equal(fetch.mock.callCount(), 0);
  await writeFile(join(dir, 'auth.json'), JSON.stringify({'openai-codex': {
    type: 'oauth', access: 'fake-token', accountId: 'fake-account'
  }}));
  const result = await readUsage();
  assert.doesNotMatch(result, /fake-token|fake-account/);
  const usage = JSON.parse(result);
  assert.deepEqual(usage.leftPercent, {'5h': 72, '7d': 19});
  assert.equal(usage.resetAt['5h'], 2000000000);
  assert.equal(usage.resetAt['7d'], usage.observedAt / 1000 + 900);
  fetch.mock.mockImplementation(async () => new Response(null, {status: 401}));
  assert.match(JSON.parse(await readUsage()).error, /Reconnecte/);
});

test('OpenCode Go usage response maps all three meters', async () => {
  const { parseOpenCodeUsage } = await import('../opencode-quota.js');
  const observedAt = 1797000000000;
  const usage = parseOpenCodeUsage({ usage: {
    rolling: { status: 'ok', percent: 30, resetsAt: '2026-11-21T15:00:00.000Z' },
    weekly: { status: 'rate-limited', percent: 100, resetsAt: '2026-11-23T00:00:00.000Z' },
    monthly: { status: 'ok', percent: 50, resetsAt: '2026-12-01T00:00:00.000Z' },
  } }, observedAt);
  assert.equal(usage.observedAt, observedAt);
  assert.equal(usage.windows.rolling.leftPercent, 70);
  assert.equal(usage.windows.rolling.resetAt, Date.parse('2026-11-21T15:00:00.000Z') / 1000);
  assert.equal(usage.windows.rolling.limited, false);
  assert.equal(usage.windows.weekly.leftPercent, 0);
  assert.equal(usage.windows.weekly.limited, true);
  assert.equal(usage.windows.monthly.leftPercent, 50);
  assert.equal(usage.windows.monthly.resetAt, Date.parse('2026-12-01T00:00:00.000Z') / 1000);
  assert.throws(() => parseOpenCodeUsage({}));
  assert.throws(() => parseOpenCodeUsage({ usage: null }));
});
