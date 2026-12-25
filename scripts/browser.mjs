import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

/** A registry-distributed Chromium keeps visual tests usable in restricted CI.
 * A developer can instead point to any installed Chromium via the environment.
 */
export async function browserOptions() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--enable-unsafe-swiftshader'] };
  }
  if (process.platform !== 'linux' || process.arch !== 'x64') return {};
  const { default: chromium, inflate } = await import('@sparticuz/chromium');
  const moduleDirectory = dirname(fileURLToPath(import.meta.resolve('@sparticuz/chromium')));
  await inflate(join(moduleDirectory, '..', 'bin', 'al2023.tar.br'));
  return {
    executablePath: await chromium.executablePath(),
    args: chromium.args.filter(flag => !['--disable-web-security', '--allow-running-insecure-content', '--disable-site-isolation-trials'].includes(flag)),
    env: { ...process.env, LD_LIBRARY_PATH: [join(tmpdir(), 'al2023', 'lib'), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') },
  };
}
