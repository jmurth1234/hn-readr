// Run inside the article so its text can stay in view when the viewport changes.
export const preserveArticlePosition = `(() => {
  let position;
  let reading = true;
  let width = innerWidth;
  let height = innerHeight;
  let frame;

  function remember() {
    if (!reading || width !== innerWidth || height !== innerHeight) return;
    const range = document.documentElement.scrollHeight - innerHeight;
    const element = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    if (!element || range <= 0) return;
    const rect = element.getBoundingClientRect();
    position = {
      element,
      fraction: (innerHeight / 2 - rect.top) / Math.max(1, rect.height),
      progress: scrollY / range,
      bottom: scrollY >= range - 2,
    };
  }

  function restore() {
    if (!position || reading) return;
    const range = document.documentElement.scrollHeight - innerHeight;
    const rect = position.element.getBoundingClientRect();
    let target = position.progress * range;
    if (position.bottom) target = range;
    else if (position.element.isConnected && rect.height)
      target = scrollY + rect.top + rect.height * position.fraction - innerHeight / 2;
    window.scrollTo({top: target, behavior: 'instant'});
  }

  function resize() {
    width = innerWidth;
    height = innerHeight;
    reading = false;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(restore);
  }

  function resume() { reading = true; }
  for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown'])
    window.addEventListener(event, resume, {passive: true});
  window.addEventListener('scroll', remember, {passive: true});
  window.addEventListener('resize', resize);
})();`;
