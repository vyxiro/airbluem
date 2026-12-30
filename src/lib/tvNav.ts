// Lightweight 10-foot Android TV / Smart TV D-pad spatial navigation helper.
// Only activates when arrow keys are pressed outside inputs, modals, and the player.

const FOCUSABLE_SEL =
  'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"]), .media-card, .top10-card, .ott-tile, .cw-card';

export function installTvDpadNavigation() {
  if (typeof window === 'undefined') return () => {};

  const onKeyDown = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const target = e.target as HTMLElement | null;
    if (
      !target ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.closest('.player-root') ||
      target.closest('.modal-backdrop')
    ) {
      return;
    }

    const active = document.activeElement as HTMLElement | null;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SEL)).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 8 && r.height > 8 && el.offsetParent !== null;
    });
    if (nodes.length === 0) return;

    if (!active || active === document.body || !nodes.includes(active)) {
      e.preventDefault();
      nodes[0].focus({ preventScroll: false });
      return;
    }

    const cur = active.getBoundingClientRect();
    const cx = cur.left + cur.width / 2;
    const cy = cur.top + cur.height / 2;

    let best: HTMLElement | null = null;
    let bestScore = Infinity;

    for (const el of nodes) {
      if (el === active) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width / 2;
      const ey = r.top + r.height / 2;
      const dx = ex - cx;
      const dy = ey - cy;

      if (e.key === 'ArrowRight' && dx <= 12) continue;
      if (e.key === 'ArrowLeft' && dx >= -12) continue;
      if (e.key === 'ArrowDown' && dy <= 12) continue;
      if (e.key === 'ArrowUp' && dy >= -12) continue;

      const primary = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? Math.abs(dx) : Math.abs(dy);
      const cross = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
      const score = primary + cross * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (best) {
      e.preventDefault();
      best.focus({ preventScroll: false });
      best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
