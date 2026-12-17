#!/usr/bin/env node
// Checks an `npm pack` tarball before it is published.
// Usage: node scripts/verify-pack.mjs <tarball.tgz> [--expect-version <version>]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const PACKAGE_NAME = '@ssv-labs/ssv-sdk';
const REPOSITORY_URL = 'git+https://github.com/ssvlabs/ssv-sdk.git';
const ROOT_FILES = new Set([
  'package.json',
  'README.md',
  'LICENSE',
  'CHANGELOG.md',
]);
const FORBIDDEN = [
  /(^|\/)\.env/,
  /(^|\/)\.npmrc$/,
  /(^|\/)node_modules\//,
  /\.(test|spec)\.[cm]?[jt]s$/,
  /\.tsbuildinfo$/,
];
const INSTALL_HOOKS = ['preinstall', 'install', 'postinstall'];

const args = process.argv.slice(2);
const tarball = args.find((arg) => !arg.startsWith('--'));
const versionFlag = args.indexOf('--expect-version');
const expectedVersion = versionFlag === -1 ? undefined : args[versionFlag + 1];

if (
  !tarball ||
  (versionFlag !== -1 && !expectedVersion) ||
  tarball === expectedVersion
) {
  console.error(
    'Usage: node scripts/verify-pack.mjs <tarball.tgz> [--expect-version <version>]',
  );
  process.exit(2);
}

const tar = (...tarArgs) =>
  execFileSync('tar', tarArgs, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });

const entries = tar('-tzf', tarball)
  .split('\n')
  .filter((entry) => entry && !entry.endsWith('/'));
const errors = [];

const files = new Set();
for (const entry of entries) {
  if (!entry.startsWith('package/')) {
    errors.push(`entry outside package/: ${entry}`);
    continue;
  }
  const file = entry.slice('package/'.length);
  files.add(file);
  if (!file.startsWith('dist/') && !ROOT_FILES.has(file))
    errors.push(`unexpected file: ${file}`);
  if (FORBIDDEN.some((pattern) => pattern.test(file)))
    errors.push(`forbidden file: ${file}`);
}

let manifest = {};
if (files.has('package.json')) {
  manifest = JSON.parse(tar('-xzOf', tarball, 'package/package.json'));
} else {
  errors.push('package.json is missing');
}

if (manifest.name !== PACKAGE_NAME)
  errors.push(`name is ${manifest.name}, expected ${PACKAGE_NAME}`);
if (expectedVersion && manifest.version !== expectedVersion) {
  errors.push(`version is ${manifest.version}, expected ${expectedVersion}`);
}
// npm provenance requires the repository URL to match the publishing repository.
if (manifest.repository?.url !== REPOSITORY_URL) {
  errors.push(
    `repository.url is ${manifest.repository?.url}, expected ${REPOSITORY_URL}`,
  );
}
for (const hook of INSTALL_HOOKS) {
  if (manifest.scripts?.[hook])
    errors.push(`install hook "${hook}" would run on consumers' machines`);
}

const targets = new Set();
const collect = (value) => {
  if (typeof value === 'string') targets.add(value);
  else if (value && typeof value === 'object')
    Object.values(value).forEach(collect);
};
collect([manifest.main, manifest.module, manifest.types, manifest.exports]);
for (const target of targets) {
  if (!files.has(target.replace(/^\.\//, '')))
    errors.push(`entry point is missing from the tarball: ${target}`);
}
for (const required of ['README.md', 'LICENSE']) {
  if (!files.has(required)) errors.push(`${required} is missing`);
}

if (errors.length > 0) {
  console.error(`${tarball} failed verification:`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const sha256 = createHash('sha256').update(readFileSync(tarball)).digest('hex');
console.log(
  `${manifest.name}@${manifest.version}: ${files.size} files, ${targets.size} entry points, sha256 ${sha256}`,
);
