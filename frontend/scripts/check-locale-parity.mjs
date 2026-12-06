import en from '../src/i18n/locales/en.js';
import ru from '../src/i18n/locales/ru.js';

function keys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object' ? keys(value, path) : [path];
  });
}

const enKeys = new Set(keys(en));
const ruKeys = new Set(keys(ru));
const missingRu = [...enKeys].filter((key) => !ruKeys.has(key));
const missingEn = [...ruKeys].filter((key) => !enKeys.has(key));

if (missingRu.length || missingEn.length) {
  if (missingRu.length) {
    console.error('Missing in ru:', missingRu.join(', '));
  }
  if (missingEn.length) {
    console.error('Missing in en:', missingEn.join(', '));
  }
  process.exit(1);
}

console.log(`Locale parity OK (${enKeys.size} keys)`);
