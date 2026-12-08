const home = /^\/(?:index\.html)?$/;
const ignored = 'a,button,input,select,textarea,[contenteditable],dialog,[draggable="true"],.card,.checker,.spot,[data-point],nardino-logo';
const threshold = 72;

if (window.top === window && !home.test(location.pathname) && matchMedia('(any-pointer: coarse)').matches) {
 const install = () => {
  let gesture;
  let indicator;
  let refreshing = false;
  document.documentElement.style.overscrollBehaviorY = 'contain';
  document.body.style.overscrollBehaviorY = 'contain';

  function show(distance, ready) {
   if (!indicator) {
    indicator = document.createElement('div');
    indicator.setAttribute('role', 'status');
    indicator.style.cssText = 'position:fixed;z-index:100001;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;translate:-50% 0;padding:7px 12px;border:1px solid #bb9257;border-radius:9px;background:#13233b;color:#ffdf96;font:600 13px system-ui;pointer-events:none;white-space:nowrap';
    document.body.append(indicator);
   }
   const fa = document.documentElement.lang === 'fa';
   indicator.textContent = ready ? (fa ? 'برای تازه‌سازی رها کنید' : 'Release to refresh') : (fa ? 'برای تازه‌سازی پایین بکشید' : 'Pull to refresh');
   indicator.style.transform = 'translateY(' + Math.min(52, distance * .45) + 'px)';
   indicator.hidden = false;
  }

  function reset() {
   gesture = null;
   if (indicator) indicator.hidden = true;
  }

  document.addEventListener('touchstart', event => {
   reset();
   if (refreshing || event.touches.length !== 1 || (document.scrollingElement?.scrollTop ?? 0) > 1) return;
   const path = event.composedPath();
   if (path.some(node => node.matches?.(ignored) || node.scrollTop > 1)) return;
   const touch = event.touches[0];
   gesture = { x: touch.clientX, y: touch.clientY, ready: false };
  }, { passive: true });

  document.addEventListener('touchmove', event => {
   if (!gesture) return;
   if (event.touches.length !== 1 || !event.cancelable || (document.scrollingElement?.scrollTop ?? 0) > 1) {
    reset();
    return;
   }
   const touch = event.touches[0];
   const distance = touch.clientY - gesture.y;
   const sideways = Math.abs(touch.clientX - gesture.x);
   if (distance < -5 || sideways > Math.max(12, distance * .7)) {
    reset();
    return;
   }
   if (distance <= 8) {
    gesture.ready = false;
    if (indicator) indicator.hidden = true;
    return;
   }
   event.preventDefault();
   gesture.ready = distance >= threshold;
   show(distance, gesture.ready);
  }, { passive: false });

  document.addEventListener('touchend', () => {
   const ready = gesture?.ready;
   reset();
   if (ready && !refreshing) {
    refreshing = true;
    location.reload();
   }
  }, { passive: true });
  document.addEventListener('touchcancel', reset, { passive: true });
 };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
 else install();
}
