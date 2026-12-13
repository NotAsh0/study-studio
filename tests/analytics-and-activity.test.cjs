const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const analyticsSource = fs.readFileSync(path.join(root, 'analytics.js'), 'utf8');
const cloudSource = fs.readFileSync(path.join(root, 'cloud.js'), 'utf8');

function runAnalytics(hostname) {
  const scripts = [];
  const window = { location: { hostname }, vaq: [] };
  const document = {
    createElement: tag => ({ tag }),
    head: { append: script => scripts.push(script) }
  };

  vm.runInNewContext(analyticsSource, { window, document });
  return { scripts, window };
}

test('Vercel pageview script loads only on production Vercel hosts', () => {
  for (const hostname of ['studystudio-tracker.vercel.app', 'snucstudies.vercel.app']) {
    const { scripts } = runAnalytics(hostname);
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].src, '/_vercel/insights/script.js');
    assert.equal(scripts[0].defer, true);
  }

  for (const hostname of ['notash0.github.io', 'localhost', 'snucstudies-git-preview.vercel.app']) {
    assert.equal(runAnalytics(hostname).scripts.length, 0);
  }
});

function memoryStorage(seed = new Map()) {
  return {
    getItem: key => seed.has(key) ? seed.get(key) : null,
    setItem: (key, value) => seed.set(key, String(value)),
    removeItem: key => seed.delete(key)
  };
}

function createCloudHarness(storage, rpcCalls) {
  let authListener;
  const session = { user: { id: 'account-1', email: 'private@example.invalid' } };
  const elements = new Map([
    ['#accountButton', {}],
    ['#syncIndicator', { setAttribute() {} }]
  ]);
  const workspace = {
    version: 1,
    profiles: [{
      id: 'profile-1', name: 'Test', courses: [], statuses: ['Not started'],
      progress: {}, scores: {}, rules: []
    }]
  };
  let currentWorkspace = workspace;

  const builder = {
    select() { return this; },
    eq() { return this; },
    async maybeSingle() { return { data: null, error: null }; }
  };
  const client = {
    auth: {
      onAuthStateChange(callback) { authListener = callback; },
      async getSession() { return { data: { session }, error: null }; }
    },
    from() { return builder; },
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      return { data: null, error: null };
    }
  };
  const window = {
    STUDY_CLOUD_CONFIG: {
      url: 'https://project.supabase.co',
      publishableKey: 'sb_publishable_test'
    },
    supabase: { createClient: () => client },
    addEventListener() {}
  };
  const context = {
    window,
    document: { querySelector: selector => elements.get(selector) || null },
    localStorage: storage,
    sessionStorage: memoryStorage(),
    console: { warn() {} },
    structuredClone,
    setTimeout,
    clearTimeout,
    Blob,
    URL,
    Date
  };

  vm.runInNewContext(cloudSource, context);
  return {
    api: window.StudyCloud,
    session,
    authEvent(event, nextSession) { authListener(event, nextSession); },
    adapter: {
      read: () => currentWorkspace,
      replace: value => { currentWorkspace = value; },
      render() {},
      blank: () => workspace
    }
  };
}

test('signed-in account records activity once per UTC day without blocking workspace load', async () => {
  const storage = memoryStorage();
  const calls = [];
  const first = createCloudHarness(storage, calls);
  await first.api.init(first.adapter);
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(first.api.isLoading(), false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'record_study_activity');
  assert.equal(calls[0].args, undefined);
  assert.equal(storage.getItem('study-activity:account-1'), new Date().toISOString().slice(0, 10));

  first.authEvent('SIGNED_IN', first.session);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(calls.length, 1);

  const second = createCloudHarness(storage, calls);
  await second.api.init(second.adapter);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
});
