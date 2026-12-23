import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const viteBin = path.resolve(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

const api = spawn(process.execPath, [path.resolve(__dirname, 'src', 'index.js')], {
  cwd: rootDir,
  stdio: 'inherit',
});

const web = spawn(process.execPath, [viteBin, 'frontend'], {
  cwd: rootDir,
  stdio: 'inherit',
});

let closing = false;
function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  if (!api.killed) api.kill('SIGTERM');
  if (!web.killed) web.kill('SIGTERM');
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

api.on('exit', (code) => {
  if (!closing && code && code !== 0) {
    console.error(`[VocaBridge] API server exited with code ${code}`);
    shutdown(code);
  }
});

web.on('exit', (code) => {
  if (!closing && code && code !== 0) {
    console.error(`[VocaBridge] Vite dev server exited with code ${code}`);
    shutdown(code);
  }
});
