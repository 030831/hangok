// Removes the previous build's hashed files so old ones do not pile up next to the new ones.
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

rmSync(fileURLToPath(new URL('../assets', import.meta.url)), { recursive: true, force: true });
