/**
 * Global motion layer: smooth scroll (Lenis) + GSAP ScrollTrigger reveals.
 * ES modules run once per page, so every section script that imports this
 * shares the same Lenis instance and ScrollTrigger setup.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
// The address bar showing or hiding must not re-measure the page mid-scroll.
ScrollTrigger.config({ ignoreMobileResize: true });

/** One set of timings for every reveal. */
const REVEAL = { duration: 0.8, ease: 'power3.out', y: 24 };
// Touch screens keep their native scrolling.
const touch = window.matchMedia('(pointer: coarse)').matches;

export const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export let lenis: Lenis | null = null;

if (!prefersReducedMotion && !touch) {
  lenis = new Lenis({ lerp: 0.11, smoothWheel: true, autoRaf: false });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

/** Smoothly scroll to an in-page anchor, honouring the fixed nav. */
export function scrollToHash(hash: string) {
  const target = hash === '#top' ? document.body : document.querySelector<HTMLElement>(hash);
  if (!target) return;
  const offset = -(document.querySelector('.nav')?.getBoundingClientRect().height ?? 72) - 8;
  if (lenis) lenis.scrollTo(target, { offset, duration: 1.2 });
  else target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
}

document.addEventListener('click', (event) => {
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!link) return;
  const hash = link.getAttribute('href');
  if (!hash || hash === '#') return;
  if (hash !== '#top' && !document.querySelector(hash)) return;
  event.preventDefault();
  scrollToHash(hash);
  history.replaceState(null, '', hash === '#top' ? location.pathname : hash);
});

function initReveals() {
  if (prefersReducedMotion) return;

  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      ...REVEAL,
      opacity: 0,
      delay: Number(el.dataset.revealDelay || 0),
      // Drop the inline styles afterwards so CSS hover/active transforms work.
      clearProps: 'transform,opacity',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });

  gsap.utils.toArray<HTMLElement>('[data-reveal-stagger]').forEach((group) => {
    const children = Array.from(group.children) as HTMLElement[];
    if (!children.length) return;
    gsap.from(children, {
      ...REVEAL,
      opacity: 0,
      stagger: 0.07,
      clearProps: 'transform,opacity',
      scrollTrigger: { trigger: group, start: 'top 87%', once: true },
    });
  });
}

/**
 * Run `fn` after every module script on the page has executed (DOMContentLoaded).
 * ScrollTriggers are refreshed in creation order, so triggers that sit below a
 * pinned section must be created after that pin exists.
 */
export function afterSectionsReady(fn: () => void) {
  if (document.readyState === 'complete') fn();
  else window.addEventListener('DOMContentLoaded', fn, { once: true });
}

/** Pause CSS loops in sections that are off screen: browsers keep repainting nearby ones. */
function pauseOffscreen() {
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle('is-offscreen', !e.isIntersecting)),
    { rootMargin: '80px 0px' },
  );
  document.querySelectorAll('main > section').forEach((section) => io.observe(section));
}

afterSectionsReady(() => {
  pauseOffscreen();
  initReveals();
  ScrollTrigger.refresh();
});

// Layout can shift once web fonts load: re-measure every trigger.
document.fonts?.ready.then(() => ScrollTrigger.refresh());
window.addEventListener('load', () => ScrollTrigger.refresh());

export { gsap, ScrollTrigger };
