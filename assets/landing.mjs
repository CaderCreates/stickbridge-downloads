// Explanatory artwork only: no device access, transfers, storage, networking,
// release metadata or installer controls. All meaningful content is in HTML.
function createDataField(canvas) {
  if (!canvas) return () => {};
  let context;
  try { context = canvas.getContext('2d'); } catch { return () => {}; }
  if (!context) return () => {};

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = matchMedia('(forced-colors: active)');
  const duration = 1050;
  let frame = 0;
  let started = null;
  let visible = false;
  let entered = false;
  let reverse = false;
  let width = 0;
  let height = 0;
  let bars = [];

  function draw(progress = 1) {
    context.clearRect(0, 0, width, height);
    const scan = (reverse ? 1 - progress : progress) * width;
    for (const bar of bars) {
      const distance = Math.abs(bar.x - scan);
      const emphasis = progress < 1 ? Math.max(0, 1 - distance / 65) * .28 : 0;
      context.fillStyle = `rgba(245,245,242,${Math.min(1, bar.alpha + emphasis)})`;
      context.fillRect(bar.x, 0, bar.width, height);
      // A narrow, authored discontinuity links the lines, not a telemetry trace.
      const gap = height * (.57 + Math.sin(bar.x / width * Math.PI * 2.3) * .045);
      context.clearRect(bar.x, gap, bar.width, 2);
    }
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    started = null;
    draw();
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(box.width));
    const nextHeight = Math.max(1, Math.round(box.height));
    if (width === nextWidth && height === nextHeight) return;
    stop();
    width = nextWidth;
    height = nextHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Re-seeding makes a given size deterministic, including after resizing.
    let seed = 0xea37693c;
    const random = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
    bars = [];
    const unit = Math.max(1, width / 560);
    for (let x = 0; x < width && bars.length < 140;) {
      const barWidth = (random() > .82 ? 3 + random() * 3 : 1 + random()) * unit;
      bars.push({ x: Math.round(x), width: Math.max(1, Math.round(barWidth)), alpha: .38 + random() * .55 });
      x += barWidth + (2 + random() * 6) * unit;
    }
    draw();
    canvas.parentElement.classList.add('has-canvas');
  }

  function tick(time) {
    frame = 0;
    if (document.hidden || !visible || reduced.matches || contrast.matches) { stop(); return; }
    if (started === null) started = time;
    const elapsed = Math.min(1, (time - started) / duration);
    draw(1 - Math.pow(1 - elapsed, 3));
    if (elapsed < 1) frame = requestAnimationFrame(tick);
    else { started = null; draw(); }
  }

  function replay(direction) {
    stop();
    reverse = direction === 'to-usb';
    if (!visible || document.hidden || reduced.matches || contrast.matches) return;
    frame = requestAnimationFrame(tick);
  }

  resize();
  // Unsupported observers retain static art instead of running unseen work.
  if (typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting && entries[0].intersectionRatio > 0;
      if (!visible) stop();
      else if (!entered) { entered = true; replay('to-windows'); }
    }, { threshold: 0 });
    observer.observe(canvas);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { entered = true; stop(); }
    // Never resume the old timeline or replay merely on tab restoration.
  });
  window.addEventListener('pagehide', stop);
  reduced.addEventListener('change', stop);
  contrast.addEventListener('change', stop);
  return replay;
}

const replay = createDataField(document.querySelector('#data-field'));
const diagram = document.querySelector('#transfer-diagram');
const controls = document.querySelector('.direction-controls');
const route = document.querySelector('#transfer-route');
const explanation = document.querySelector('#transfer-explanation');
const usbRole = document.querySelector('[data-usb-role]');
const pcRole = document.querySelector('[data-pc-role]');
const directions = {
  'to-windows': {
    route: 'ext2 USB drive to Windows PC',
    explanation: 'Read from the USB drive. Keep the original on the drive.',
    usb: 'Original file', pc: 'New file copy'
  },
  'to-usb': {
    route: 'Windows PC to ext2 USB drive',
    explanation: 'Explicitly enable USB writing. Keep the original on your PC.',
    usb: 'New file copy', pc: 'Original file'
  }
};
if (diagram && controls && route && explanation && usbRole && pcRole) {
  const buttons = controls.querySelectorAll('[data-transfer-direction]');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const direction = button.dataset.transferDirection;
      const content = directions[direction];
      if (!content || diagram.dataset.direction === direction) return;
      diagram.dataset.direction = direction;
      route.textContent = content.route;
      explanation.textContent = content.explanation;
      usbRole.textContent = content.usb;
      pcRole.textContent = content.pc;
      for (const candidate of buttons) candidate.setAttribute('aria-pressed', String(candidate === button));
      replay(direction);
    });
  }
  controls.hidden = false;
}
