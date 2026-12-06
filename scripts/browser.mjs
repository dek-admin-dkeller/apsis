/**
 * What the two scripts that drive a headless browser share (smoke.mjs, shots.mjs): where to find
 * one, and how to stop it for good.
 *
 * Stopping matters on Windows. `kill()` ends only the first process, and Edge (often Chrome too)
 * hands over to a second browser process as it starts, so the process this script spawned is
 * already gone and `taskkill /PID <its pid> /T` finds nothing. A dozen processes were left behind
 * by every run, and after an afternoon of runs there were hundreds, with the processor at 96 %.
 * The browser is therefore found by the one thing that is certainly its own: the temporary
 * profile folder named on its command line.
 */

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';

/** The first browser found: $CHROME, then Chrome, then (Windows) Edge, which is Chromium and speaks the same protocol. */
export const BROWSER = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((path) => path && existsSync(path));

/**
 * Stop a browser started with `--user-data-dir=<profile>`, all of its processes.
 * `child` is what `spawn` returned; `profile` the folder made for this run (its name is unique).
 */
export function stopBrowser(child, profile) {
  if (process.platform !== 'win32') {
    child.kill();
    return;
  }
  spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); // enough when the browser did not hand over
  const find = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match '${basename(profile)}' -and $_.CommandLine -notmatch '--type=' -and $_.Name -match 'msedge|chrome' } | ForEach-Object { taskkill.exe /PID $_.ProcessId /T /F | Out-Null }`;
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', find], { stdio: 'ignore', windowsHide: true });
}
