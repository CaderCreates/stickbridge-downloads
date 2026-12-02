// This changes an explanatory diagram only. It never accesses devices,
// transfers files, fetches metadata, or controls installer availability.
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
    usb: 'Original file',
    pc: 'New file copy'
  },
  'to-usb': {
    route: 'Windows PC to ext2 USB drive',
    explanation: 'Explicitly enable USB writing. Keep the original on your PC.',
    usb: 'New file copy',
    pc: 'Original file'
  }
};
if (diagram && controls && route && explanation && usbRole && pcRole) {
  const buttons = controls.querySelectorAll('[data-transfer-direction]');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const direction = button.dataset.transferDirection;
      const content = directions[direction];
      if (!content) return;
      diagram.dataset.direction = direction;
      route.textContent = content.route;
      explanation.textContent = content.explanation;
      usbRole.textContent = content.usb;
      pcRole.textContent = content.pc;
      for (const candidate of buttons) {
        candidate.setAttribute('aria-pressed', String(candidate === button));
      }
    });
  }
  controls.hidden = false;
}
