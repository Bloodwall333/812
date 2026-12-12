import { describe, expect, it } from 'vitest';
import { toWave } from '../../src/lib/recorder';
import { flushChat, getChat, loadChat, sendText } from '../../src/lib/chat';

describe('voice waveform', () => {
  it('is 40 digits, peak normalised to 9', () => {
    const w = toWave([0.1, 0.5, 0.2, 1, 0.05]);
    expect(w).toHaveLength(40);
    expect(w).toMatch(/^[0-9]+$/);
    expect(w).toContain('9');
  });
  it('handles silence', () => { expect(toWave([])).toBe('3'.repeat(40)); });
});

describe('chat text', () => {
  it('trims, refuses blanks and persists the index', async () => {
    await loadChat();
    expect(sendText('   \n  ')).toBeNull();
    sendText('\n\nolá mundo  \n');
    await flushChat();
    expect(getChat().msgs.at(-1)?.text).toBe('olá mundo');
    const saved = JSON.parse(localStorage.getItem('misanthropy.chat.v1')!);
    expect(saved.msgs.at(-1).text).toBe('olá mundo');
  });
});
