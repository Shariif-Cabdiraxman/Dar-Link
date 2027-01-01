import { spawn } from 'node:child_process';
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this script through npm');
const children = ['@daryeel/api', '@daryeel/web'].map(workspace =>
  spawn(process.execPath, [npm, 'run', 'dev', '-w', workspace], { stdio: 'inherit' })
);
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) child.on('exit', code => stop(code ?? 1));
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
