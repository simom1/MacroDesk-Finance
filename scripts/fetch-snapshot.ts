import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { MarketSnapshotResponse } from '../src/types/market';
import { mergeMetricLists } from '../src/utils/snapshotBuilder';

process.env.MACRODESK_NO_SERVER = '1';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function fetchWithRetry(attempts = 3): Promise<MarketSnapshotResponse> {
  const { getSnapshot } = await import('../server.ts');
  let lastSnapshot: MarketSnapshotResponse | null = null;

  for (let i = 0; i < attempts; i += 1) {
    const snapshot = await getSnapshot(true);
    lastSnapshot = snapshot;
    const totalCount =
      snapshot.tabs.macro.length + snapshot.tabs.gold.length + snapshot.tabs.etf.length;
    if (totalCount >= 12 && snapshot.warnings.length === 0) {
      return snapshot;
    }
    if (i < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
    }
  }

  if (!lastSnapshot) {
    throw new Error('Failed to fetch snapshot.');
  }
  return lastSnapshot;
}

async function main() {
  const publicDir = path.resolve(__dirname, '../public');
  fs.mkdirSync(publicDir, { recursive: true });
  const outPath = path.join(publicDir, 'snapshot.json');

  let existing: MarketSnapshotResponse | null = null;
  if (fs.existsSync(outPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(outPath, 'utf-8')) as MarketSnapshotResponse;
    } catch {
      existing = null;
    }
  }

  const fresh = await fetchWithRetry(3);
  const merged: MarketSnapshotResponse = existing
    ? {
        updatedAt: fresh.updatedAt,
        cached: false,
        syncMode: 'static-snapshot',
        tabs: {
          macro: mergeMetricLists(existing.tabs.macro ?? [], fresh.tabs.macro),
          gold: mergeMetricLists(existing.tabs.gold ?? [], fresh.tabs.gold),
          etf: mergeMetricLists(existing.tabs.etf ?? [], fresh.tabs.etf),
        },
        warnings: fresh.warnings,
      }
    : {
        ...fresh,
        syncMode: 'static-snapshot',
      };

  fs.writeFileSync(outPath, JSON.stringify(merged, null, 2), 'utf-8');
  console.log(`Wrote static snapshot to ${outPath} (updatedAt=${merged.updatedAt})`);
}

main().catch((err) => {
  console.error('Failed to fetch snapshot:', err);
  process.exit(1);
});
