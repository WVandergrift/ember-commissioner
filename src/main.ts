import { Capacitor } from '@capacitor/core';
import { generateHomeKey, parseHomeKey, type HomeKey } from './homeKey';
import { CommissionerNfc, type NfcAvailability } from './nfcWriter';
import './styles.css';

const rootElement = document.querySelector<HTMLElement>('#app');
if (!rootElement) throw new Error('Commissioner root element is missing.');
const root: HTMLElement = rootElement;

let homeKey: HomeKey | null = null;
let availability: NfcAvailability | null = null;
let busy = false;
let status = '';
let statusKind: 'info' | 'success' | 'error' = 'info';

render();

// Give WebKit a chance to paint the shell before the first native bridge call.
// Capacitor uses a synchronous JavaScript prompt while dispatching iOS plugin
// calls, so invoking a plugin during initial module evaluation can leave the
// launch screen looking like a crash if that dispatch is delayed.
requestAnimationFrame(() => {
  requestAnimationFrame(() => void loadAvailability());
});

window.addEventListener('beforeunload', () => {
  if (Capacitor.isNativePlatform()) void CommissionerNfc.cancel().catch(() => undefined);
});

async function loadAvailability(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    availability = { supported: false, enabled: false };
    render();
    return;
  }
  try {
    availability = await CommissionerNfc.isAvailable();
  } catch {
    availability = { supported: false, enabled: false };
  }
  render();
}

function render(): void {
  root.innerHTML = `
    <section class="shell">
      <header>
        <div class="brand"><span class="mark">E</span><span>EMBER LABS</span></div>
        <span class="pill">COMMISSIONER</span>
      </header>
      <article class="card">
        <p class="eyebrow">Home Key</p>
        <h1>Commission an NFC sticker</h1>
        <p class="lede">Generate a unique credential, then write and verify it as a URI NDEF record. Nothing leaves this device.</p>
        ${homeKey ? credentialMarkup(homeKey) : emptyMarkup()}
        ${status ? `<p class="status ${statusKind}" role="status">${escapeHtml(status)}</p>` : ''}
      </article>
      <p class="footnote">Development utility · Treat every generated Home Key as an installation credential.</p>
    </section>
  `;
  bindActions();
}

function emptyMarkup(): string {
  return `
    <div class="empty">
      <span class="nfc-glyph" aria-hidden="true">)))</span>
      <p>No credential has been generated in this session.</p>
    </div>
    <button id="generate" class="primary" type="button" ${busy ? 'disabled' : ''}>Generate Home Key</button>
  `;
}

function credentialMarkup(key: HomeKey): string {
  return `
    <div class="credential-grid">
      <label>Tag ID<input readonly value="${key.tagId}" /></label>
      <label>Tag key<input readonly value="${key.tagKey}" /></label>
      <label class="uri">NDEF URI<textarea readonly rows="4">${key.url}</textarea></label>
    </div>
    <div class="actions">
      <button id="write" class="primary" type="button" ${writeDisabled() ? 'disabled' : ''}>${busy ? 'Hold near sticker…' : 'Write and verify sticker'}</button>
      <button id="copy" class="secondary" type="button" ${busy ? 'disabled' : ''}>Copy URI</button>
      <button id="generate" class="text-button" type="button" ${busy ? 'disabled' : ''}>Generate another</button>
    </div>
    ${availabilityMarkup()}
  `;
}

function availabilityMarkup(): string {
  if (!Capacitor.isNativePlatform()) return '<p class="hint">NFC writing is available in the iOS and Android companion app.</p>';
  if (availability === null) return '<p class="hint">Checking NFC availability…</p>';
  if (!availability.supported) return '<p class="hint error-text">This device does not support NFC writing.</p>';
  if (!availability.enabled) return '<p class="hint error-text">NFC is disabled. Enable it in device settings and check again.</p>';
  return '<p class="hint">Ready for a blank or rewritable NDEF sticker.</p>';
}

function writeDisabled(): boolean {
  return busy || !Capacitor.isNativePlatform() || !availability?.supported || !availability.enabled;
}

function bindActions(): void {
  document.querySelector('#generate')?.addEventListener('click', generateCredential);
  document.querySelector('#copy')?.addEventListener('click', () => void copyCredential());
  document.querySelector('#write')?.addEventListener('click', () => void writeCredential());
}

function generateCredential(): void {
  if (homeKey && !window.confirm('Replace the current Home Key? It cannot be recovered after this screen is replaced.')) return;
  homeKey = generateHomeKey();
  status = 'Credential generated locally. Write it before leaving this screen.';
  statusKind = 'info';
  render();
}

async function copyCredential(): Promise<void> {
  if (!homeKey) return;
  try {
    await navigator.clipboard.writeText(homeKey.url);
    status = 'NDEF URI copied.';
    statusKind = 'success';
  } catch {
    status = 'Could not copy the URI. Select it manually instead.';
    statusKind = 'error';
  }
  render();
}

async function writeCredential(): Promise<void> {
  if (!homeKey || writeDisabled()) return;
  busy = true;
  status = 'Waiting for an NFC sticker…';
  statusKind = 'info';
  render();
  try {
    const result = await CommissionerNfc.write({ url: homeKey.url });
    const verified = parseHomeKey(result.url);
    if (verified.url !== homeKey.url) throw new Error('The sticker read-back did not match the generated Home Key.');
    status = `Sticker written and verified${result.capacity ? ` · ${result.capacity} byte capacity` : ''}.`;
    statusKind = 'success';
  } catch (error) {
    if (errorCode(error) === 'nfc_retap_required') {
      status = error instanceof Error ? error.message : String(error);
      statusKind = 'info';
    } else if (errorCode(error) !== 'nfc_cancelled') {
      status = error instanceof Error ? error.message : String(error);
      statusKind = 'error';
    } else {
      status = 'NFC write cancelled.';
      statusKind = 'info';
    }
  } finally {
    busy = false;
    render();
  }
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code || '')
    : '';
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character] || character);
}
