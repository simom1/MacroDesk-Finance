import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

process.env.MACRODESK_NO_SERVER = '1';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const { getSnapshot } = await import('../server.ts');
  const snapshot = await getSnapshot(true);
  const publicDir = path.resolve(__dirname, '../public');
  fs.mkdirSync(publicDir, { recursive: true });
  const outPath = path.join(publicDir, 'snapshot.json');
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  console.log(`Wrote static snapshot to ${outPath}`);
}

main().catch((err) => {
  console.error('Failed to fetch snapshot:', err);
  process.exit(1);
});
