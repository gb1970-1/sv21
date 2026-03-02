// vibe app (prototype) — v21 patch
// goals in this patch:
// - make all buttons actually do something (share/copy/send/footer)
// - make start screen vertically centered
// - make HOLD reliable on mobile + nicer progress ring
// - align bottom buttons consistently

const screens = Array.from(document.querySelectorAll('.screen'));
const toastEl = document.getElementById('toast');

const state = {
  pendingGuesses: 1,
  streakDays: 0,
  selectedMode: 'friends',
  selectedVibe: null,
  lastReaction: null,
};

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  window.clearTimeout(showToast._t);
  showToast._t = window.setTimeout(() => toastEl.classList.remove('show'), 1400);
}

function showScreen(id) {
  screens.forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}

// ---------------------------
// Start screen
// ---------------------------
const mysteryText = document.getElementById('mysteryText');
const tapReveal = document.getElementById('tapReveal');
const openDaily = document.getElementById('openDaily');

function renderStartCopy() {
  // Avoid fake counts by default.
  mysteryText.textContent = state.pendingGuesses > 1
    ? `someone guessed your vibe`
    : `someone guessed your vibe`;
}

renderStartCopy();

tapReveal?.addEventListener('click', () => {
  showScreen('screen-hold');
});

openDaily?.addEventListener('click', () => {
  showScreen('screen-daily');
});

// Footer links (prototype: simple dialogs)
function wireFooter(id, title) {
  const el = document.getElementById(id);
  el?.addEventListener('click', (e) => {
    e.preventDefault();
    alert(`${title}\n\nPrototype placeholder.`);
  });
}
wireFooter('link-age', '13+');
wireFooter('link-privacy', 'Privacy');
wireFooter('link-terms', 'Terms');
wireFooter('link-imprint', 'Imprint');

// ---------------------------
// HOLD to reveal (reliable + progress ring)
// ---------------------------
const holdButton = document.getElementById('holdButton');
const holdHint = document.getElementById('holdHint');
const backFromHold = document.getElementById('backFromHold') || document.querySelector('#screen-hold .back');
const progressCircle = document.querySelector('#holdRing .progress');

let holding = false;
let holdStart = 0;
let raf = 0;
const HOLD_MS = 900;
const DASH = 565; // matches CSS dasharray

function setRingProgress(p) {
  if (!progressCircle) return;
  const clamped = Math.max(0, Math.min(1, p));
  const offset = DASH * (1 - clamped);
  progressCircle.style.strokeDashoffset = String(offset);
}

function stopHold(reset = true) {
  holding = false;
  window.cancelAnimationFrame(raf);
  raf = 0;
  if (reset) setRingProgress(0);
  if (holdHint) holdHint.textContent = 'keep holding…';
}

function tick() {
  if (!holding) return;
  const elapsed = performance.now() - holdStart;
  const p = elapsed / HOLD_MS;
  setRingProgress(p);
  if (holdHint) holdHint.textContent = p < 0.65 ? 'keep holding…' : 'almost…';
  if (p >= 1) {
    stopHold(false);
    showScreen('screen-result');
    return;
  }
  raf = window.requestAnimationFrame(tick);
}

function startHold(ev) {
  // prevent scroll / long-press menu
  ev?.preventDefault?.();
  if (holding) return;
  holding = true;
  holdStart = performance.now();
  setRingProgress(0);

  // capture pointer so we don't miss pointerup on mobile
  try {
    if (ev?.pointerId != null) holdButton?.setPointerCapture(ev.pointerId);
  } catch (_) {}

  raf = window.requestAnimationFrame(tick);
}

function endHold() {
  if (!holding) return;
  stopHold(true);
}

if (holdButton) {
  // Pointer events (best)
  holdButton.addEventListener('pointerdown', startHold, { passive: false });
  holdButton.addEventListener('pointerup', endHold);
  holdButton.addEventListener('pointercancel', endHold);
  holdButton.addEventListener('pointerleave', endHold);

  // Touch fallback
  holdButton.addEventListener('touchstart', startHold, { passive: false });
  holdButton.addEventListener('touchend', endHold);
  holdButton.addEventListener('touchcancel', endHold);

  // Mouse fallback
  holdButton.addEventListener('mousedown', startHold);
  holdButton.addEventListener('mouseup', endHold);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) endHold();
});

backFromHold?.addEventListener('click', () => {
  stopHold(true);
  showScreen('screen-start');
});

// ---------------------------
// Result screen actions
// ---------------------------
const sendBack = document.getElementById('sendBack');
const shareStory = document.getElementById('shareStory');
const shareLink = document.getElementById('shareLink');
const openMore = document.getElementById('openMore');

sendBack?.addEventListener('click', () => {
  showScreen('screen-guess');
});

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    // fallback
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  }
}

function buildShareText() {
  const pct = document.querySelector('#screen-result .percent')?.textContent || '??%';
  const pills = Array.from(document.querySelectorAll('#screen-result .pill')).map(x => x.textContent.trim());
  const g = pills[0] || 'a vibe';
  const y = pills[1] || 'a vibe';
  return `someone guessed my vibe… ${pct} match\n\nthey guessed: ${g}\ni am: ${y}\n\ncan you guess mine?`;
}

shareLink?.addEventListener('click', async () => {
  const link = location.href;
  const ok = await copyToClipboard(link);
  showToast(ok ? 'link copied' : 'could not copy');
});

shareStory?.addEventListener('click', async () => {
  const text = buildShareText();
  // Use native share when available.
  if (navigator.share) {
    try {
      await navigator.share({ text, url: location.href });
      return;
    } catch (_) {
      // fall back to copy
    }
  }
  const ok = await copyToClipboard(text);
  showToast(ok ? 'story text copied' : 'could not copy');
});

// Reactions copy emoji
document.getElementById('reactions')?.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-emoji]');
  if (!btn) return;
  const emoji = btn.getAttribute('data-emoji');
  document.querySelectorAll('#reactions button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.lastReaction = emoji;
  const ok = await copyToClipboard(emoji);
  showToast(ok ? `copied ${emoji}` : 'could not copy');
});

// Again buttons (data-back)
document.querySelectorAll('[data-back]').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-back');
    if (target) showScreen(target);
  });
});

// ---------------------------
// Guess screen
// ---------------------------
const sendGuess = document.getElementById('sendGuess');
const vibeEls = Array.from(document.querySelectorAll('.vibe'));
const modeEls = Array.from(document.querySelectorAll('.mode'));

function setMode(mode) {
  state.selectedMode = mode;
  modeEls.forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
}

setMode(state.selectedMode);

modeEls.forEach(b => {
  b.addEventListener('click', () => setMode(b.dataset.mode));
});

vibeEls.forEach(v => {
  v.addEventListener('click', () => {
    vibeEls.forEach(x => x.classList.remove('active'));
    v.classList.add('active');
    state.selectedVibe = v.getAttribute('data-vibe') || v.textContent.trim();
  });
});

sendGuess?.addEventListener('click', async () => {
  if (!state.selectedVibe) {
    showToast('pick a vibe first');
    return;
  }
  // Prototype: treat send as success, and return to result.
  showToast('sent');
  state.pendingGuesses = Math.max(0, state.pendingGuesses - 1);
  renderStartCopy();
  showScreen('screen-result');
});

// ---------------------------
// Daily vibe screen
// ---------------------------
document.getElementById('dailySend')?.addEventListener('click', () => {
  showScreen('screen-guess');
});

// ---------------------------
// More modal (icebreakers)
// ---------------------------
const modalOverlay = document.getElementById('modalOverlay');
const modalClose = document.getElementById('modalClose');

function openModal() {
  if (!modalOverlay) return;
  modalOverlay.style.display = 'flex';
}
function closeModal() {
  if (!modalOverlay) return;
  modalOverlay.style.display = 'none';
}

openMore?.addEventListener('click', openModal);
modalClose?.addEventListener('click', closeModal);
modalOverlay?.addEventListener('click', (e) => {
  if (e.target === modalOverlay) closeModal();
});

modalOverlay?.addEventListener('click', async (e) => {
  const item = e.target.closest('.modalItem');
  if (!item) return;
  const text = item.getAttribute('data-copy') || item.textContent.trim();
  const ok = await copyToClipboard(text);
  showToast(ok ? 'copied' : 'could not copy');
});
