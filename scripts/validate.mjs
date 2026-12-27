import fs from 'fs';
import vm from 'vm';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const htmlPath = path.join(root, 'index.html');
const cssPath = path.join(root, 'styles.css');

function fail(msg) {
  console.error('❌ VALIDATION FAILED:', msg);
  process.exit(1);
}

if (!fs.existsSync(htmlPath)) fail('Missing index.html');
if (!fs.existsSync(cssPath)) fail('Missing styles.css');

const html = fs.readFileSync(htmlPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');

if (css.length < 10000) fail('styles.css looks too small (' + css.length + ' bytes)');
if (/cdn\.tailwindcss\.com/i.test(html)) fail('index.html still references cdn.tailwindcss.com');
if (!/<meta\s+http-equiv="Content-Security-Policy"/i.test(html)) fail('Missing Content-Security-Policy meta tag');
if (!/<link\s+rel="stylesheet"\s+href="styles\.css"/i.test(html)) fail('Missing link to styles.css');

const requiredIds = [
  'pinInput', 'btnTogglePinVis', 'tpLoginPhone4', 'btnTogglePhone4Vis',
  'tab-submissionCheck', 'subCheckAdminELearningBar', 'settingsAutoBackupBox'
];
for (const id of requiredIds) {
  if (!html.includes('id="' + id + '"')) fail('Missing required element id="' + id + '"');
}

if (!html.includes('[=+\\-@\\t\\r]') || html.includes('const escCsv =')) {
  fail('CSV formula injection guard missing or unguarded escCsv found');
}

const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
let match;
let scriptCount = 0;
while ((match = scriptRegex.exec(html)) !== null) {
  const typeMatch = /type\s*=\s*["']([^"']+)["']/i.exec(match[0]);
  if (typeMatch && typeMatch[1].toLowerCase() === 'application/json') continue;
  const code = match[1];
  if (!code.trim()) continue;
  scriptCount++;
  try {
    new vm.Script(code, { filename: `index.html:script#${scriptCount}` });
  } catch (err) {
    fail(`JS syntax error in inline <script> #${scriptCount}: ${err.message}`);
  }
}

if (scriptCount < 1) fail('No inline JavaScript blocks found to validate');
console.log(`✅ Validation passed: ${scriptCount} inline script(s), styles.css (${css.length} bytes), CSP, and required guards verified.`);
