// Starts ShopMate AI on this computer with one command:
//
//     node start.mjs        (or: npm start, or double-click start.bat on Windows)
//
// It installs the packages the first time, starts the backend and the
// website together, and opens http://localhost:5173 in your browser.
// Press Ctrl + C (or close the window) to stop both.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const backend = path.join(root, 'backend');
const frontend = path.join(root, 'frontend');
const BACKEND_PORT = 3001;
const WEBSITE_PORT = 5173;
const WEBSITE_URL = `http://localhost:${WEBSITE_PORT}`;

const say = (text = '') => console.log(text);
const stop = (text) => {
  say('');
  say(text);
  say('');
  process.exit(1);
};

// ---- 1. Node.js must be recent enough -------------------------------------

if (Number(process.versions.node.split('.')[0]) < 20) {
  stop(`ShopMate AI needs Node.js 20 or newer. You have ${process.versions.node}.\nInstall the LTS version from https://nodejs.org and run this again.`);
}

// ---- 2. The two addresses must be free -------------------------------------

// Is something already answering on this port? (Checks both the IPv4 and the
// IPv6 form of "localhost", because Windows may use either.)
function portInUse(port) {
  const tryHost = (host) => new Promise((resolve) => {
    const socket = net.connect({ port, host });
    socket.setTimeout(700);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
    socket.once('error', () => resolve(false));
  });
  return Promise.all([tryHost('127.0.0.1'), tryHost('::1')]).then((results) => results.some(Boolean));
}

for (const [port, what] of [[BACKEND_PORT, 'the backend'], [WEBSITE_PORT, 'the website']]) {
  if (await portInUse(port)) {
    stop(`Port ${port} is already in use, and ${what} needs it.\nIs another copy (or the old StudyMate project) still running? Close that terminal window, then run this again.`);
  }
}

// ---- 3. Settings file (backend/.env) ---------------------------------------

const envFile = path.join(backend, '.env');
if (!fs.existsSync(envFile)) {
  // If the StudyMate project is on this computer, its keys work here too
  // (the setting names are the same). Ask before copying anything.
  // Looked for next to this folder, in the home folder and on the Desktop.
  const earlier = [root, os.homedir(), path.join(os.homedir(), 'Desktop')]
    .flatMap((place) => ['studymate-ai', 'studymate-ai-repo'].map((name) => path.resolve(place === root ? path.join(root, '..') : place, name, 'backend', '.env')))
    .find((file) => fs.existsSync(file));

  let copied = false;
  if (earlier && process.stdin.isTTY) {
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    say('');
    say('Found the settings of your StudyMate project:');
    say(`  ${earlier}`);
    const answer = await prompt.question('Use the same API keys for ShopMate? The file is copied on this computer only. [Y/n] ');
    prompt.close();
    if (!/^n/i.test(answer.trim())) {
      fs.copyFileSync(earlier, envFile);
      copied = true;
      say('Copied to backend/.env');
    }
  }

  if (!copied) {
    fs.copyFileSync(path.join(backend, '.env.example'), envFile);
    say('');
    say('Created backend/.env from the template. It has no AI key yet, so the');
    say('site will open but say "The AI isn\'t connected yet".');
    say('To connect it: open backend/.env, paste your OpenRouter key after');
    say('OPENROUTER_API_KEY= , save, and run this again.');
  }
}

// ---- 4. Install packages (first run, or after an update) --------------------

function needsInstall(folder) {
  const installed = path.join(folder, 'node_modules', '.package-lock.json');
  if (!fs.existsSync(installed)) return true;
  const wanted = path.join(folder, 'package-lock.json');
  return fs.existsSync(wanted) && fs.statSync(wanted).mtimeMs > fs.statSync(installed).mtimeMs;
}

for (const [folder, name] of [[backend, 'backend'], [frontend, 'website']]) {
  if (!needsInstall(folder)) continue;
  say('');
  say(`Installing the ${name}'s packages (first run only, this can take a minute)...`);
  // npm is a .cmd file on Windows, which must be run through the shell.
  const result = spawnSync('npm install --no-audit --no-fund', { cwd: folder, stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    stop(`Installing the ${name}'s packages failed. Check your internet connection and run this again.`);
  }
}

// ---- 5. Start both parts ----------------------------------------------------

say('');
say('Starting ShopMate AI...');

const children = [
  spawn(process.execPath, ['server.js'], { cwd: backend, stdio: 'inherit' }),
  spawn(process.execPath, [path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js')], { cwd: frontend, stdio: 'inherit' }),
];

let stopping = false;
function shutDown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exit(code);
}

for (const child of children) {
  // If one part stops, stop the other too rather than leave half a site running.
  child.on('exit', (code) => {
    if (!stopping) {
      say('');
      say('One part of ShopMate AI stopped, so the other was stopped too. Read the message above for the reason.');
      shutDown(code || 1);
    }
  });
}
process.on('SIGINT', () => shutDown(0));
process.on('SIGTERM', () => shutDown(0));

// ---- 6. Wait until it answers, then open the browser ------------------------

async function waitFor(port, seconds = 60) {
  for (let tries = 0; tries < seconds * 2; tries += 1) {
    if (await portInUse(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

if ((await waitFor(BACKEND_PORT)) && (await waitFor(WEBSITE_PORT))) {
  say('');
  say('  ShopMate AI is running.');
  say(`  Website:  ${WEBSITE_URL}`);
  say(`  Backend:  http://localhost:${BACKEND_PORT}/api/health`);
  say('  To stop:  press Ctrl + C, or close this window.');
  say('');

  if (!process.argv.includes('--no-open')) {
    const opener = process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '', WEBSITE_URL]]
      : process.platform === 'darwin'
        ? ['open', [WEBSITE_URL]]
        : ['xdg-open', [WEBSITE_URL]];
    // If no browser can be opened automatically, the address above still works.
    spawn(opener[0], opener[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  }
} else if (!stopping) {
  say('');
  say(`ShopMate AI is taking a long time to start. Try opening ${WEBSITE_URL} yourself in a moment.`);
}
