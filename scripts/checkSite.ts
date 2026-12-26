import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '.output', 'public');

/** Cloudflare refuses a deployment past either of these. */
const MAX_FILES = 20_000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const MAX_PAGE_BYTES = 1024 * 1024;

/** Nuxt's blank fallback, which nothing serves. */
const IGNORED_PAGES = new Set(['200.html']);

const problems: string[] = [];

function unescape(value: string): string {
  return value.replaceAll('&amp;', '&');
}

function idsIn(html: string): Set<string> {
  return new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]!));
}

/** Addresses of everything on this site that a page links to or loads. */
function targetsIn(html: string): Set<string> {
  const single = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((match) => match[1]!);
  const sets = [...html.matchAll(/\ssrcset="([^"]+)"/g)].flatMap((match) =>
    match[1]!.split(/,\s+/).map((entry) => entry.trim().split(/\s+/)[0]!),
  );
  return new Set(
    [...single, ...sets].map(unescape).filter((target) => /^\/(?!\/)|^#/.test(target)),
  );
}

/** The file that answers `path`, or undefined when nothing does. */
function resolveFile(path: string): string | undefined {
  const file = join(ROOT, decodeURIComponent(path));
  if (existsSync(file) && statSync(file).isFile()) return file;
  const index = join(file, 'index.html');
  return existsSync(index) ? index : undefined;
}

if (!existsSync(ROOT)) {
  console.error(`${ROOT} is missing. Run "pnpm build" first.`);
  process.exit(1);
}

const files = readdirSync(ROOT, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

if (files.length > MAX_FILES) problems.push(`${files.length} files, over the ${MAX_FILES} limit`);
for (const file of files) {
  const { size } = statSync(file);
  const limit = file.endsWith('.html') ? MAX_PAGE_BYTES : MAX_FILE_BYTES;
  if (size > limit) problems.push(`${relative(ROOT, file)} is ${size} bytes, over ${limit}`);
}

const pages = files.filter(
  (file) => file.endsWith('.html') && !IGNORED_PAGES.has(relative(ROOT, file)),
);
const idsByFile = new Map<string, Set<string>>();
const targetsByFile = new Map<string, Set<string>>();
for (const file of pages) {
  const html = readFileSync(file, 'utf8');
  idsByFile.set(file, idsIn(html));
  targetsByFile.set(file, targetsIn(html));
  if (!/<title>[^<]+<\/title>/.test(html)) problems.push(`${relative(ROOT, file)} has no title`);
}

for (const [page, targets] of targetsByFile) {
  for (const target of targets) {
    const { pathname, hash } = new URL(target, 'http://site');
    const file = target.startsWith('#') ? page : resolveFile(pathname);
    if (!file) {
      problems.push(`${relative(ROOT, page)} points to ${target}, which does not exist`);
    } else if (pathname.includes('&')) {
      problems.push(`${relative(ROOT, page)} uses ${target}, which Cloudflare redirects`);
    } else if (hash && idsByFile.get(file)?.has(decodeURIComponent(hash.slice(1))) === false) {
      problems.push(`${relative(ROOT, page)} points to ${target}, but that id is missing`);
    }
  }
}

if (problems.length > 0) {
  console.error(problems.slice(0, 50).join('\n'));
  console.error(`${problems.length} problems in ${pages.length} pages`);
  process.exit(1);
}
console.log(`${pages.length} pages and ${files.length} files, no problems`);
