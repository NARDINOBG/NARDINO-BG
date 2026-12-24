const button = document.querySelector('.game-menu > .play-now');
if (button) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = ['letters', 'words', 'all', 'flicker', 'double', 'ember'];
  let bag = [], last, visible = false, timer;
  function stop() {
    clearTimeout(timer);
    timer = undefined;
    delete button.dataset.neon;
  }
  function canPlay() {
    return visible && !document.hidden && !reduced.matches &&
      document.documentElement.dataset.access === 'allowed' &&
      !button.matches(':focus-visible, :active');
  }
  function next() {
    if (!canPlay()) return stop();
    if (!bag.length) {
      bag = scenes.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag.at(-1) === last) [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
    }
    last = bag.pop();
    button.dataset.neon = last;
    timer = setTimeout(next, 2000);
  }
  function sync() {
    if (!canPlay()) stop();
    else if (timer === undefined) next();
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, { threshold: 0.1 }).observe(button);
  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-access']
  });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  button.addEventListener('focus', sync);
  button.addEventListener('blur', sync);
}
