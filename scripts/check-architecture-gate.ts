/**
 * Architecture Gate Check — Verifies strict Dual-Layer separation:
 * /src/engine/*.ts must contain ZERO React, DOM, Firebase, Google Maps, or UI imports.
 */
import fs from 'node:fs';
import path from 'node:path';

const ENGINE_DIR = path.resolve('src/engine');
const FORBIDDEN_PATTERNS = [
  /from\s+['"]react['"]/,
  /from\s+['"]react-dom/,
  /from\s+['"]lucide-react['"]/,
  /from\s+['"]@vis\.gl/,
  /from\s+['"]firebase/,
  /\bwindow\./,
  /\bdocument\./,
  /\blocalStorage\b/,
];

const files = fs.readdirSync(ENGINE_DIR).filter((f) => f.endsWith('.ts'));
let violations = 0;

for (const file of files) {
  const content = fs.readFileSync(path.join(ENGINE_DIR, file), 'utf8');
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(content)) {
      console.error(`ARCHITECTURE VIOLATION in src/engine/${file}: matched ${pattern}`);
      violations++;
    }
  }
}

if (violations > 0) {
  process.exit(1);
}
console.log(`Architecture Gate PASSED: ${files.length} pure TypeScript engine files verified with 0 UI/OS imports.`);
