import { getReleaseState } from './release.mjs';

const button = document.querySelector('#windows-download');
const label = document.querySelector('[data-download-label]');
const statusNodes = document.querySelectorAll('[data-release-status]');
const details = document.querySelector('#installer-details');

function showUnavailable(state, message) {
  if (button) {
    button.removeAttribute('href');
    button.removeAttribute('download');
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('tabindex', '-1');
  }
  if (label) label.textContent = state === 'unpublished' ? 'Windows download pending' : 'Windows download unavailable';
  if (details) details.hidden = true;
  for (const node of statusNodes) {
    node.dataset.state = state;
    node.textContent = message;
  }
}

function text(selector, value) {
  for (const node of document.querySelectorAll(selector)) node.textContent = value;
}

async function loadRelease() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  for (const node of statusNodes) node.hidden = false;
  try {
    // Only this local metadata is fetched. The installer is never prefetched or requested automatically.
    const response = await fetch(new URL('../release.json', import.meta.url), { cache: 'no-store', credentials: 'omit', signal: controller.signal });
    if (!response.ok) throw new Error('Release metadata unavailable');
    const state = getReleaseState(await response.json());
    if (!state.enabled) {
      const message = state.status === 'unpublished'
        ? 'The installer is not published yet. Download will open after release checks.'
        : 'Release information could not be confirmed. Download is unavailable; reload this page to try again.';
      showUnavailable(state.status, message);
      return;
    }
    if (button) {
      button.href = state.href;
      button.setAttribute('download', state.filename);
      button.setAttribute('aria-disabled', 'false');
      button.removeAttribute('tabindex');
      button.removeAttribute('role');
    }
    if (label) label.textContent = 'Download Windows setup';
    text('[data-release-version]', state.version);
    text('[data-release-filename]', state.filename);
    text('[data-release-size]', `${new Intl.NumberFormat('en-US').format(state.sizeBytes)} bytes`);
    text('[data-release-sha256]', state.sha256);
    const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(state.publishedAt));
    text('[data-release-date]', `${date} (UTC)`);
    for (const node of statusNodes) {
      node.dataset.state = 'published';
      node.textContent = `v${state.version} · ${new Intl.NumberFormat('en-US').format(state.sizeBytes)} bytes · Hosted on GitHub`;
    }
    if (details) details.hidden = false;
  } catch {
    showUnavailable('unavailable', 'Release information could not be loaded. Download is unavailable; reload this page to try again.');
  } finally {
    clearTimeout(timeout);
  }
}

void loadRelease();
