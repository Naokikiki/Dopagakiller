import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = path.resolve(__dirname, '..', 'dopagakiller.user.js');
const scriptSource = fs.readFileSync(SCRIPT_PATH, 'utf8');

// ---------------------------------------------------------------------------
// Minimal DOM + ShadowDOM + Event Harness (zero external dependencies)
// ---------------------------------------------------------------------------
class FakeClassList {
  constructor(el) {
    this._el = el;
    this._set = new Set();
  }
  _syncFromString(str) {
    this._set = new Set((str || '').split(/\s+/).filter(Boolean));
  }
  _toString() {
    return Array.from(this._set).join(' ');
  }
  add(...names) {
    for (const n of names) if (n) this._set.add(n);
    this._el._className = this._toString();
  }
  remove(...names) {
    for (const n of names) this._set.delete(n);
    this._el._className = this._toString();
  }
  contains(name) {
    return this._set.has(name);
  }
}

class FakeStyle {
  constructor() {
    this._props = new Map();
  }
  setProperty(k, v) {
    this._props.set(k, v);
    this[k] = v;
  }
  getPropertyValue(k) {
    return this._props.get(k) || '';
  }
  removeProperty(k) {
    this._props.delete(k);
    delete this[k];
  }
}

class FakeNode {
  constructor(nodeType) {
    this.nodeType = nodeType;
    this.parentNode = null;
    this.childNodes = [];
    this._text = '';
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get children() {
    return this.childNodes.filter((c) => c.nodeType === 1);
  }
  get textContent() {
    if (this.nodeType === 3) return this._text;
    if (this.childNodes.length === 0) return this._text;
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(val) {
    this.childNodes = [];
    this._text = String(val ?? '');
  }
  appendChild(child) {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  removeChild(child) {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }
}

function matchesSingleSelector(el, rawSel) {
  if (!el || el.nodeType !== 1) return false;
  const sel = rawSel.trim();
  if (!sel) return false;

  if (sel.includes(' ')) {
    const parts = sel.split(/\s+/).filter(Boolean);
    const last = parts[parts.length - 1];
    if (!matchesSingleSelector(el, last)) return false;
    let cur = el.parentNode;
    let pi = parts.length - 2;
    while (cur && pi >= 0) {
      if (cur.nodeType === 1 && matchesSingleSelector(cur, parts[pi])) {
        pi--;
      }
      cur = cur.parentNode;
    }
    return pi < 0;
  }

  let rest = sel;
  const notMatches = [];
  rest = rest.replace(/:not\(([^)]+)\)/g, (_, inner) => {
    notMatches.push(inner);
    return '';
  });
  for (const nm of notMatches) {
    if (matchesSingleSelector(el, nm)) return false;
  }

  const attrMatches = [];
  rest = rest.replace(/\[([^\]=^$*]+)(?:([*^$]?=)"([^"]*)")?\]/g, (_, k, op, v) => {
    attrMatches.push({ k: k.trim(), op: op || null, v: v ?? '' });
    return '';
  });

  const idMatches = [];
  rest = rest.replace(/#([A-Za-z0-9_-]+)/g, (_, id) => {
    idMatches.push(id);
    return '';
  });
  const classMatches = [];
  rest = rest.replace(/\.([A-Za-z0-9_-]+)/g, (_, cls) => {
    classMatches.push(cls);
    return '';
  });

  const tag = rest.trim().toLowerCase();
  if (tag && tag !== '*' && el.tagName.toLowerCase() !== tag) return false;
  for (const id of idMatches) {
    if (el.id !== id) return false;
  }
  for (const cls of classMatches) {
    if (!el.classList.contains(cls)) return false;
  }
  for (const { k, op, v } of attrMatches) {
    const actual = el.getAttribute(k);
    if (actual === null) return false;
    if (op === '=' && actual !== v) return false;
    if (op === '^=' && !actual.startsWith(v)) return false;
    if (op === '*=' && !actual.includes(v)) return false;
  }
  return true;
}

function matchesSelector(el, selector) {
  return selector.split(',').some((part) => matchesSingleSelector(el, part));
}

class FakeElement extends FakeNode {
  constructor(tagName) {
    super(1);
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map();
    this.style = new FakeStyle();
    this.classList = new FakeClassList(this);
    this._className = '';
    this.listeners = new Map();
    this.shadowRoot = null;
    this.paused = false;
    this.muted = false;
    this.checked = false;
    this.value = '';
    this.clickedCount = 0;
  }
  get id() {
    return this.getAttribute('id') || '';
  }
  set id(v) {
    this.setAttribute('id', v);
  }
  get className() {
    return this._className;
  }
  set className(v) {
    this._className = String(v || '');
    this.classList._syncFromString(this._className);
  }
  setAttribute(k, v) {
    const val = String(v);
    this.attrs.set(k, val);
    if (k === 'class') this.className = val;
  }
  getAttribute(k) {
    if (k === 'class') return this._className || null;
    return this.attrs.has(k) ? this.attrs.get(k) : null;
  }
  removeAttribute(k) {
    this.attrs.delete(k);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  dispatchEvent(evt) {
    evt.target = evt.target || this;
    const list = this.listeners.get(evt.type) || [];
    for (const fn of list) fn(evt);
    if (evt.type === 'click' && typeof this.onclick === 'function') {
      this.onclick(evt);
    }
  }
  click() {
    this.clickedCount += 1;
    this.dispatchEvent({ type: 'click', target: this, preventDefault() {}, stopImmediatePropagation() {} });
  }
  focus() {}
  pause() {
    this.paused = true;
  }
  attachShadow() {
    this.shadowRoot = new FakeElement('#shadow-root');
    return this.shadowRoot;
  }
  closest(selector) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (matchesSelector(cur, selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.childNodes) {
        if (ch.nodeType === 1) {
          if (matchesSelector(ch, selector)) out.push(ch);
          walk(ch);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function createHarness(initialUrl, initialStorage = {}) {
  let currentUrl = new URL(initialUrl);
  const replacedUrls = [];
  const intervals = [];
  const windowListeners = new Map();
  const storageMap = new Map(Object.entries(initialStorage));
  const sessionMap = new Map();

  const documentElement = new FakeElement('html');
  const head = new FakeElement('head');
  const body = new FakeElement('body');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const document = {
    documentElement,
    head,
    body,
    readyState: 'complete',
    visibilityState: 'visible',
    createElement: (tag) => new FakeElement(tag),
    createTextNode: (txt) => {
      const n = new FakeNode(3);
      n.textContent = txt;
      return n;
    },
    getElementById: (id) => documentElement.querySelector(`#${id}`),
    querySelector: (sel) => documentElement.querySelector(sel),
    querySelectorAll: (sel) => documentElement.querySelectorAll(sel),
    addEventListener: (type, fn) => {
      if (!windowListeners.has('doc:' + type)) windowListeners.set('doc:' + type, []);
      windowListeners.get('doc:' + type).push(fn);
    },
  };

  const location = {
    get href() {
      return currentUrl.href;
    },
    set href(v) {
      currentUrl = new URL(v, currentUrl.origin);
    },
    get origin() {
      return currentUrl.origin;
    },
    get hostname() {
      return currentUrl.hostname;
    },
    get pathname() {
      return currentUrl.pathname;
    },
    get search() {
      return currentUrl.search;
    },
    replace(v) {
      const next = new URL(v, currentUrl.origin);
      replacedUrls.push(next.href);
      currentUrl = next;
    },
    reload() {},
  };

  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  };
  const sessionStorage = {
    getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
    setItem: (k, v) => sessionMap.set(k, String(v)),
    removeItem: (k) => sessionMap.delete(k),
  };

  const windowObj = {
    document,
    location,
    localStorage,
    sessionStorage,
    history: { length: 2, back() {} },
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      const list = windowListeners.get(evt.type) || [];
      for (const fn of list) fn(evt);
    },
    setInterval(fn, ms) {
      intervals.push({ fn, ms });
      return intervals.length;
    },
    setTimeout(fn) {
      fn();
      return 1;
    },
    requestAnimationFrame(fn) {
      fn();
      return 1;
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    console,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Math,
    JSON,
    RegExp,
    encodeURIComponent,
    decodeURIComponent,
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;

  function boot() {
    vm.runInNewContext(scriptSource, windowObj, { filename: 'dopagakiller.user.js' });
  }

  function navigate(newPath) {
    currentUrl = new URL(newPath, currentUrl.origin);
    windowObj.dispatchEvent({ type: 'popstate' });
  }

  function getShadow() {
    const host = document.getElementById('dopagakiller-ui-host');
    return host ? host.shadowRoot : null;
  }

  return {
    windowObj,
    document,
    location,
    localStorage,
    replacedUrls,
    intervals,
    boot,
    navigate,
    getShadow,
  };
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`✅ PASS: ${name}`);
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// 1. Static originality, CSP safety & privacy audit
test('Static audit: original branding (zero third-party name overlap), Trusted Types safe, zero network/GM calls', () => {
  assert.match(scriptSource, /\/\/ ==UserScript==/);
  assert.match(scriptSource, /\/\/ ==\/UserScript==/);
  assert.match(scriptSource, /@name\s+ドパガキラー/);
  assert.match(scriptSource, /@license\s+MIT/);
  assert.match(scriptSource, /@grant\s+none/);
  assert.match(scriptSource, /@run-at\s+document-start/);
  assert.match(scriptSource, /@inject-into\s+content/);
  assert.match(scriptSource, /@noframes/);

  // Brand differentiation check
  assert.doesNotMatch(scriptSource, new RegExp('social' + 'lite', 'i'), 'Must not contain any third-party brand references');
  assert.match(scriptSource, /dopagakiller-ui-host/);

  // CSP & Privacy checks
  assert.doesNotMatch(scriptSource, /\.innerHTML\b/);
  assert.doesNotMatch(scriptSource, /\.outerHTML\b/);
  assert.doesNotMatch(scriptSource, /insertAdjacentHTML/);
  assert.doesNotMatch(scriptSource, /\bGM_/);
  assert.doesNotMatch(scriptSource, /\bfetch\s*\(/);
  assert.doesNotMatch(scriptSource, /XMLHttpRequest/);
  assert.doesNotMatch(scriptSource, /\beval\s*\(/);
});

// 2. Instagram: Reels feed blocked, video paused, reclaimed time shown
test('Instagram: /reels/ blocks feed, pauses video, and displays DopaGakiller reclaimed-time counter', () => {
  const h = createHarness('https://www.instagram.com/reels/');
  const vid = h.document.createElement('video');
  vid.paused = false;
  h.document.body.appendChild(vid);

  h.boot();

  assert.equal(vid.paused, true);
  const sr = h.getShadow();
  assert.equal(sr.querySelector('.dgk-guard').classList.contains('open'), true);
  assert.match(sr.querySelector('.dgk-guard-badge').textContent, /ドパガキラー/);
  assert.match(sr.querySelector('.dgk-guard-reclaim').textContent, /約 5 分を取り戻しました/);
});

// 3. Instagram: Single DM reel allows 1st video with scroll lock, blocks 2nd reel, keeps comments scrollable
test('Instagram: single reel allows 1st video with scroll lock and blocks swiping to 2nd reel', () => {
  const h = createHarness('https://www.instagram.com/direct/t/999/');
  h.boot();

  h.navigate('/reel/ABC_111/');
  assert.equal(h.document.documentElement.getAttribute('data-dgk-scroll-lock'), '1');
  assert.equal(h.getShadow().querySelector('.dgk-guard').classList.contains('open'), false);

  let prevented = false;
  h.windowObj.dispatchEvent({ type: 'touchstart', touches: [{ clientY: 300 }] });
  h.windowObj.dispatchEvent({
    type: 'touchmove',
    touches: [{ clientY: 240 }],
    target: h.document.body,
    preventDefault() {
      prevented = true;
    },
    stopImmediatePropagation() {},
  });
  assert.equal(prevented, true);

  h.navigate('/reel/XYZ_222/');
  assert.equal(h.getShadow().querySelector('.dgk-guard').classList.contains('open'), true);
});

// 4. Instagram: Keeps Stories visible on / by default, strips Follow-button/Ad/Suggested/caught-up posts, supports opt-in ?variant=following
test('Instagram: keeps Stories visible on /, hides non-followed/Ad/Suggested posts, supports opt-in ?variant=following', () => {
  // Default (balanced): stays on / so Instagram Stories bar stays visible
  const h = createHarness('https://www.instagram.com/');
  const main = h.document.createElement('main');

  // Stories section (even if a nearby heading says "Suggested for you", Stories section must NEVER be hidden)
  const storiesSection = h.document.createElement('section');
  const storyLink = h.document.createElement('a');
  storyLink.setAttribute('href', '/stories/friend_user/12345/');
  storiesSection.appendChild(storyLink);
  storiesSection.appendChild(Object.assign(h.document.createElement('span'), { textContent: 'Suggested for you' }));

  const friendPost = h.document.createElement('article');
  friendPost.appendChild(Object.assign(h.document.createElement('span'), { textContent: 'friend_user' }));

  const strangerPost = h.document.createElement('article');
  const followBtn = h.document.createElement('button');
  followBtn.textContent = 'Follow';
  const vid = h.document.createElement('video');
  vid.paused = false;
  strangerPost.appendChild(followBtn);
  strangerPost.appendChild(vid);

  const adPost = h.document.createElement('article');
  adPost.appendChild(Object.assign(h.document.createElement('span'), { textContent: 'Ad' }));

  main.appendChild(storiesSection);
  main.appendChild(friendPost);
  main.appendChild(strangerPost);
  main.appendChild(adPost);
  h.document.body.appendChild(main);

  h.boot();

  assert.equal(h.replacedUrls.length, 0);
  assert.equal(storiesSection.getAttribute('data-dgk-hidden'), null);
  assert.equal(friendPost.getAttribute('data-dgk-hidden'), null);
  assert.equal(strangerPost.getAttribute('data-dgk-hidden'), '1');
  assert.equal(vid.paused, true);
  assert.equal(adPost.getAttribute('data-dgk-hidden'), '1');

  // Recycled DOM node becomes a followed friend's post -> unhidden
  strangerPost.removeChild(followBtn);
  h.navigate('/');
  assert.equal(strangerPost.getAttribute('data-dgk-hidden'), null);

  // Opt-in igForceFollowingFeed: redirects to /?variant=following
  const hRedir = createHarness('https://www.instagram.com/?utm_source=x', {
    __dopagakiller_settings_v1__: JSON.stringify({ igForceFollowingFeed: true }),
  });
  hRedir.boot();
  assert.equal(hRedir.replacedUrls[0], 'https://www.instagram.com/?utm_source=x&variant=following');
});

// 5. YouTube: Shorts redirect, block mode, shelves/tabs hiding, history preserved, autoplay off
test('YouTube: redirects /shorts to /watch, supports strict block mode, hides Shorts UI & disables autoplay', () => {
  const h = createHarness('https://m.youtube.com/shorts/dQw4w9WgXcQ');
  h.boot();
  assert.equal(h.replacedUrls[0], 'https://m.youtube.com/watch?v=dQw4w9WgXcQ');

  const hBlock = createHarness('https://m.youtube.com/shorts/dQw4w9WgXcQ', {
    __dopagakiller_settings_v1__: JSON.stringify({ ytShortsMode: 'block' }),
  });
  hBlock.boot();
  assert.equal(hBlock.replacedUrls.length, 0);
  assert.equal(hBlock.getShadow().querySelector('.dgk-guard').classList.contains('open'), true);

  const hHome = createHarness('https://m.youtube.com/');
  const pivotShorts = hHome.document.createElement('ytm-pivot-bar-item-renderer');
  pivotShorts.textContent = 'ショート';
  hHome.document.body.appendChild(pivotShorts);
  hHome.boot();
  assert.equal(pivotShorts.getAttribute('data-dgk-hidden'), '1');
  hHome.navigate('/feed/history');
  assert.equal(hHome.document.documentElement.getAttribute('data-dgk-yt-history'), '1');
  hHome.navigate('/@creator/shorts');
  assert.equal(hHome.replacedUrls[0], 'https://m.youtube.com/@creator/videos');
});

// 6. TikTok: Profile-first workflow + quick @ID form + creator video list return
test('TikTok: profile mode auto-redirects to own profile, shows quick @ID form when unset, returns to creator video list', () => {
  const h = createHarness('https://www.tiktok.com/');
  const navProf = h.document.createElement('a');
  navProf.setAttribute('data-e2e', 'nav-profile');
  navProf.setAttribute('href', '/@me_tokyo');
  h.document.body.appendChild(navProf);
  h.boot();
  assert.equal(h.replacedUrls[0], 'https://www.tiktok.com/@me_tokyo');

  h.navigate('/@fav_artist');
  h.navigate('/@fav_artist/video/7400000000000000001');
  assert.equal(h.document.documentElement.getAttribute('data-dgk-scroll-lock'), '1');
  h.navigate('/@fav_artist/video/7400000000000000002');
  const backBtn = h.getShadow().querySelector('.dgk-guard-actions .dgk-btn-primary');
  assert.match(backBtn.textContent, /動画一覧に戻る/);
  backBtn.click();
  assert.equal(h.location.pathname, '/@fav_artist');

  const hNoId = createHarness('https://www.tiktok.com/');
  hNoId.boot();
  const inp = hNoId.getShadow().querySelector('.dgk-guard-input');
  inp.value = '@my_handle';
  hNoId.getShadow().querySelector('.dgk-guard-profile-form .dgk-btn-primary').click();
  assert.equal(hNoId.location.pathname, '/@my_handle');
});

// 7. Facebook & X
test('Facebook & X: blocks Facebook Reels and switches X Home to Following + locks immersive viewer', () => {
  const fb = createHarness('https://m.facebook.com/reels/');
  fb.boot();
  assert.equal(fb.getShadow().querySelector('.dgk-guard').classList.contains('open'), true);

  const x = createHarness('https://x.com/home');
  const tablist = x.document.createElement('div');
  tablist.setAttribute('role', 'tablist');
  const forYou = x.document.createElement('div');
  forYou.setAttribute('role', 'tab');
  forYou.setAttribute('aria-selected', 'true');
  forYou.textContent = 'おすすめ';
  const following = x.document.createElement('div');
  following.setAttribute('role', 'tab');
  following.setAttribute('aria-selected', 'false');
  following.textContent = 'フォロー中';
  tablist.appendChild(forYou);
  tablist.appendChild(following);
  x.document.body.appendChild(tablist);
  x.boot();
  assert.equal(following.clickedCount, 1);
  x.navigate('/i/immersive_media_viewer');
  assert.equal(x.document.documentElement.getAttribute('data-dgk-scroll-lock'), '1');
});

// 8. Unique DopaGakiller features: 3-tier presets & gentle 15-min nudge toast
test('DopaGakiller presets & nudge: switching to Strict preset saves strict rules, and 15-min timer shows gentle nudge toast', () => {
  const h = createHarness('https://m.youtube.com/');
  h.boot();

  const sr = h.getShadow();
  sr.querySelector('.dgk-pill').click();
  assert.equal(sr.querySelector('.dgk-modal-backdrop').classList.contains('open'), true);

  // Click 2nd preset button ("ストイック")
  const presetBtns = sr.querySelectorAll('.dgk-preset-btn');
  assert.equal(presetBtns.length, 3);
  presetBtns[1].click();

  // Save
  sr.querySelector('.dgk-footer-actions .dgk-btn-primary').click();
  const saved = JSON.parse(h.localStorage.getItem('__dopagakiller_settings_v1__'));
  assert.equal(saved.preset, 'strict');
  assert.equal(saved.ytShortsMode, 'block');
  assert.equal(saved.ytHideComments, true);
  assert.equal(saved.nudgeMinutes, 10);

  // Advance 1s timer 600 times (10 minutes) -> triggers gentle nudge toast & alert pill
  const secTimer = h.intervals.find((it) => it.ms === 1000);
  assert.ok(secTimer, '1-second session timer should exist');
  for (let i = 0; i < 600; i++) secTimer.fn();
  assert.equal(sr.querySelector('.dgk-nudge').classList.contains('open'), true);
  assert.equal(sr.querySelector('.dgk-pill').classList.contains('dgk-pill-alert'), true);
});

// 9. document-start early mount safety
test('document-start: executes cleanly before head/body exist and relocates UI host to body on DOMContentLoaded', () => {
  const h = createHarness('https://www.instagram.com/reels/');
  const realHead = h.document.head;
  const realBody = h.document.body;
  h.document.documentElement.removeChild(realHead);
  h.document.documentElement.removeChild(realBody);
  h.document.head = null;
  h.document.body = null;
  h.document.readyState = 'loading';

  h.boot();

  const hostEarly = h.document.getElementById('dopagakiller-ui-host');
  assert.ok(hostEarly);
  assert.equal(hostEarly.parentNode, h.document.documentElement);

  h.document.head = realHead;
  h.document.body = realBody;
  h.document.documentElement.appendChild(realHead);
  h.document.documentElement.appendChild(realBody);
  h.document.readyState = 'interactive';
  h.windowObj.dispatchEvent({ type: 'doc:DOMContentLoaded' });
  assert.equal(hostEarly.parentNode, realBody);
});

console.log(`\n🎉 All ${passed} DopaGakiller tests passed.`);
