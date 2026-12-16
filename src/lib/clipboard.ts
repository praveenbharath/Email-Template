/**
 * Clipboard copy with a portable fallback.
 *
 * navigator.clipboard only exists in secure contexts (HTTPS or localhost). If
 * the editor is opened over plain HTTP on a LAN IP, that API is undefined, and
 * touching it throws synchronously — which is exactly what made the earlier
 * "Copy JSON" button fail silently. This helper never throws: it tries the
 * async Clipboard API first, then falls back to a hidden textarea plus
 * document.execCommand('copy'), and reports which path succeeded.
 */

export type CopyOutcome = 'clipboard-api' | 'fallback' | 'failed';

export async function copyTextToClipboard(text: string): Promise<CopyOutcome> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return 'clipboard-api';
    } catch {
      // Fall through to the legacy path (permission denied, document not
      // focused, Firefox rejection, ...).
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    // Keep it usable for copy commands without affecting layout or scroll.
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.width = '1px';
    textarea.style.height = '1px';
    textarea.style.padding = '0';
    textarea.style.border = 'none';
    textarea.style.outline = 'none';
    textarea.style.boxShadow = 'none';
    textarea.style.background = 'transparent';
    document.body.appendChild(textarea);
    const activeElement = document.activeElement as HTMLElement | null;
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const succeeded = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (activeElement && typeof activeElement.focus === 'function') {
      activeElement.focus();
    }
    if (succeeded) return 'fallback';
  } catch {
    // Swallow and report failure below.
  }

  return 'failed';
}
