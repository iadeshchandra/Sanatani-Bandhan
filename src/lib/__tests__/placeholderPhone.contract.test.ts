/**
 * Placeholder-phone ratchet (2026-12-11).
 * =====================================================================
 * A hardcoded placeholder number (919876543210) once stood in as the
 * WhatsApp recipient in the social feed and as the fallback in the
 * Vivah desk — tapping WhatsApp there would have messaged a stranger
 * "Hari Om … ji, I found your profile on Sanatani Bandhan." The fix
 * passes the honest empty value (the chat component hides the
 * WhatsApp action when no number exists). This suite pins the fix:
 * the placeholder literal must never reappear in production source.
 * (Test fixtures may still use it as a normalisation example.)
 */

import * as fs from 'fs';
import * as path from 'path';

const SRC = path.join(__dirname, '..', '..');
const PLACEHOLDER = '919876543210';

function productionFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      out.push(...productionFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('placeholder phone ratchet', () => {
  it('no production source contains the placeholder number', () => {
    const offenders = productionFiles(SRC).filter((f) =>
      fs.readFileSync(f, 'utf-8').includes(PLACEHOLDER),
    );
    expect(offenders).toEqual([]);
  });
});
