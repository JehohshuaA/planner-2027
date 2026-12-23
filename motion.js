// Landing page motion. Nothing here runs for people who ask their system for less motion.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!calm && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('moving');

  // Things that slide up the first time they scroll into view. Siblings in a group follow one another.
  const groups = ['.stats', '#why .say', '.steps', '.rows', '.cards', '.nots', '.cta'];
  const single = ['.panel > .eyebrow', '.panel > .big', '#why > div:first-child', '.black .two'];
  for (const sel of single) for (const e of document.querySelectorAll(sel)) e.classList.add('rv');
  for (const sel of groups) for (const g of document.querySelectorAll(sel)) {
    g.classList.add('rv-group');
    [...g.children].forEach((c, i) => { c.classList.add('rv'); c.style.setProperty('--i', i); });
  }

  document.querySelectorAll('.map .pin').forEach((p, i) => p.style.setProperty('--i', i));

  const seen = new IntersectionObserver(list => {
    for (const x of list) if (x.isIntersecting) { const t = x.target; t.classList.add('in'); seen.unobserve(t);
      // Once it has arrived, hand the element back to its normal hover styles.
      if (t.classList.contains('rv')) setTimeout(() => t.classList.remove('rv', 'in'), 1600);
      if (t.matches('.stats > div')) count(t.querySelector('b'));
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
  for (const e of document.querySelectorAll('.rv, .hm, .map, .books, .site-foot')) seen.observe(e);

  // The numbers in the black strip count up from zero.
  function count(b) {
    if (!b) return;
    const end = +b.textContent.replace(/,/g, ''), t0 = performance.now(), ms = 1400;
    if (!end) return;
    b.setAttribute('aria-label', b.textContent);
    const step = now => {
      const p = Math.min(1, (now - t0) / ms), v = Math.round(end * (1 - (1 - p) ** 3));
      b.textContent = v.toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(step); else b.removeAttribute('aria-label');
    };
    requestAnimationFrame(step);
  }
}
