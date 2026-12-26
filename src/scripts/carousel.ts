/**
 * Phones: card rows (`.snap-row`) slide on their own, one card at a time.
 * A row moves only while it crosses the middle of the screen. It stops for
 * good as soon as the visitor touches it or presses pause.
 */
import { prefersReducedMotion } from './motion';

const phone = window.matchMedia('(max-width: 760px)');
const PAUSE = '<path d="M9 6v12M15 6v12"/>';
const PLAY = '<path d="M8 5.5v13l10.5-6.5z"/>';

function setup(row: HTMLElement) {
  const cards = Array.from(row.children) as HTMLElement[];
  if (cards.length < 2) return;

  const controls = document.createElement('div');
  controls.className = 'snap-controls';
  const dots = document.createElement('span');
  dots.className = 'snap-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.append(...cards.map(() => document.createElement('i')));
  const button = document.createElement('button');
  button.type = 'button';
  controls.append(dots);
  if (!prefersReducedMotion) controls.append(button);
  row.after(controls);

  let playing = !prefersReducedMotion;
  let inView = false;
  let timer = 0;

  const left = (card: HTMLElement) =>
    card.getBoundingClientRect().left - row.getBoundingClientRect().left - parseFloat(getComputedStyle(row).paddingLeft);

  const current = () => {
    // At the far end the last card cannot reach the left edge.
    if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 4) return cards.length - 1;
    const distances = cards.map((card) => Math.abs(left(card)));
    return distances.indexOf(Math.min(...distances));
  };

  const showDot = () => {
    const index = current();
    Array.from(dots.children).forEach((dot, i) => dot.classList.toggle('on', i === index));
  };

  /** Longer cards stay longer, so there is time to read them. */
  const readingTime = (card: HTMLElement) => {
    const words = (card.textContent ?? '').trim().split(/\s+/).length;
    return Math.min(14000, Math.max(3500, words * 220));
  };

  const schedule = () => {
    window.clearTimeout(timer);
    if (!playing || !inView || !phone.matches || document.hidden) return;
    const index = current();
    timer = window.setTimeout(() => {
      const next = cards[(index + 1) % cards.length];
      row.scrollTo({ left: row.scrollLeft + left(next), behavior: 'smooth' });
      schedule();
    }, readingTime(cards[index]));
  };

  const setPlaying = (value: boolean) => {
    playing = value && !prefersReducedMotion;
    button.setAttribute('aria-label', playing ? 'Pause sliding cards' : 'Play sliding cards');
    button.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${playing ? PAUSE : PLAY}</svg>`;
    schedule();
  };

  button.addEventListener('click', () => setPlaying(!playing));
  (['pointerdown', 'wheel', 'focusin', 'carousel:pause'] as const).forEach((type) =>
    row.addEventListener(type, () => playing && setPlaying(false), { passive: true }),
  );

  let settle = 0;
  row.addEventListener(
    'scroll',
    () => {
      window.clearTimeout(settle);
      // Restart the clock from the card the row has landed on.
      settle = window.setTimeout(() => {
        showDot();
        schedule();
      }, 120);
    },
    { passive: true },
  );

  new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      schedule();
    },
    { rootMargin: '-40% 0px -40% 0px' },
  ).observe(row);

  // Hide the controls while the row itself is hidden (collapsed sections).
  new ResizeObserver(() => {
    controls.hidden = row.clientWidth === 0;
  }).observe(row);

  document.addEventListener('visibilitychange', schedule);
  phone.addEventListener('change', schedule);
  showDot();
  setPlaying(playing);
}

document.querySelectorAll<HTMLElement>('.snap-row').forEach(setup);
