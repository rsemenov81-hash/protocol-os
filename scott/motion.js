import { openStreet } from './street.js?v=f29626e7f823';
// A single persistent video layer. Never downloads for reduced motion or data saving.
export function startMotion({ video, button, doc = document, win = window, nav = navigator, storage = localStorage }) {
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = nav.connection;
  let userPaused = false, blocked = false, failed = false, ready = false, generation = 0;
  let inView = !win.IntersectionObserver;
  try { userPaused = storage.getItem('scott_motion_paused') === '1'; } catch {}
  const constrained = () => reduced.matches || connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '');
  const updateButton = () => {
    button.disabled = !!constrained() || failed;
    button.textContent = constrained() || failed ? 'Motion off' : userPaused || blocked ? 'Play background' : 'Pause background';
    button.setAttribute('aria-label', button.textContent);
    button.setAttribute('aria-pressed', String(userPaused || blocked || !!constrained() || failed));
    button.title = reduced.matches ? 'Reduced motion is enabled on this device' : constrained() ? 'Data saving is enabled' : failed ? 'Still background' : '';
  };
  const sync = async () => {
    const current = ++generation;
    if (!ready || constrained() || userPaused || doc.hidden || !inView || failed) {
      video.pause();
      if (constrained() && video.getAttribute('src')) { video.removeAttribute('src'); video.load(); }
      updateButton();
      return;
    }
    if (!video.getAttribute('src')) {
      const fallback = video.dataset?.motionFallbackSrc;
      const source = fallback && video.canPlayType?.('video/mp4; codecs="avc1.64001f"') === ''
        ? fallback : video.dataset?.motionSrc || './assets/water-motion.mp4';
      video.src = new URL(source, import.meta.url).href;
    }
    video.muted = true;
    try {
      await video.play();
      if (current === generation) blocked = false;
      if (constrained() || userPaused || doc.hidden || !inView || failed) video.pause();
    } catch { if (current === generation) blocked = true; }
    updateButton();
  };
  button.addEventListener('click', () => {
    userPaused = blocked ? false : !userPaused;
    blocked = false;
    try { storage.setItem('scott_motion_paused', userPaused ? '1' : '0'); } catch {}
    sync();
  });
  const observer = win.IntersectionObserver ? new win.IntersectionObserver(entries => {
    inView = entries.some(entry => entry.isIntersecting);
    sync();
  }, { threshold: 0.01 }) : null;
  observer?.observe(video);
  doc.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  connection?.addEventListener?.('change', sync);
  video.addEventListener('error', () => { failed = true; video.pause(); updateButton(); });
  const begin = () => { ready = true; sync(); };
  const defer = () => win.requestIdleCallback ? win.requestIdleCallback(begin, { timeout: 2000 }) : win.setTimeout(begin, 600);
  if (doc.readyState === 'complete') defer(); else win.addEventListener('load', defer, { once: true });
  updateButton();
  return { sync };
}

if (typeof document !== 'undefined') {
  const video = document.getElementById('ambient-video'), button = document.getElementById('motion-toggle');
  const canvas = document.getElementById('street-canvas'), saving = navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '');
  const opened = canvas && !saving ? await openStreet({ canvas, frame: canvas.parentElement }).catch(() => null) : null;
  if (opened) { // the live street: the same play, pause and data rules as the film it replaces
    window.street = opened.street;
    opened.street.lit = Number(document.getElementById('house')?.dataset.lit || 0);
    document.dispatchEvent(new Event('street-open'));
  } else window.raiseCurtain?.(); // no opening shot on this device: straight to the doses
  if (video && button) startMotion({ video: opened?.stage || video, button });
}
