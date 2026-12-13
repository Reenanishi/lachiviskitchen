// Small, dependency-free motion helpers. Everything here is skipped when the user prefers reduced motion.
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const reducedMotion = () => !!mq?.matches;

/** Briefly add a CSS class to restart a keyframe animation (e.g. badge bump). */
export function pulse(el, cls = 'bump') {
  if (!el || reducedMotion()) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

/** Animates a small copy of `source` (emoji/image) from `from` element to the cart icon, then calls done(). */
export function flyToCart(from, source, done = () => {}) {
  const target = document.querySelector('[data-cart-button]');
  if (!from || !target || reducedMotion() || typeof Element.prototype.animate !== 'function') { done(); return; }
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (!a.width || !b.width) { done(); return; }
  const dot = document.createElement('div');
  dot.className = 'fly-dot';
  dot.setAttribute('aria-hidden', 'true');
  if (source?.src) { const img = document.createElement('img'); img.src = source.src; img.alt = ''; dot.append(img); } else dot.textContent = source?.emoji ?? '🍽️';
  const size = 36;
  const sx = a.left + a.width / 2 - size / 2;
  const sy = a.top + a.height / 2 - size / 2;
  const dx = b.left + b.width / 2 - size / 2 - sx;
  const dy = b.top + b.height / 2 - size / 2 - sy;
  Object.assign(dot.style, { left: `${sx}px`, top: `${sy}px` });
  document.body.append(dot);
  const anim = dot.animate([
    { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: 0 },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 70}px) scale(1.15)`, opacity: 1, offset: 0.45 },
    { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0.4, offset: 1 },
  ], { duration: 650, easing: 'cubic-bezier(0.45, 0.05, 0.3, 1)' });
  const finish = () => { dot.remove(); done(); };
  anim.addEventListener('finish', finish);
  anim.addEventListener('cancel', finish);
}

let observer;
/** Fade/slide elements with class "reveal" in as they scroll into view. */
export function reveal(root = document) {
  const els = [...root.querySelectorAll('.reveal:not(.in)')];
  if (!els.length) return;
  if (reducedMotion() || typeof IntersectionObserver === 'undefined') { els.forEach((el) => el.classList.add('in')); return; }
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { e.target.classList.add('in'); observer.unobserve(e.target); }
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  els.forEach((el) => observer.observe(el));
}
