import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const env = JSON.parse(await readFile('.verification/runtime.json','utf8'));
const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], { env: { ...process.env, ...env }, stdio: 'inherit' });
process.on('SIGINT', () => child.kill());
child.on('exit', (code) => process.exit(code ?? 0));
