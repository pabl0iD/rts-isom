// Strona przerwy technicznej: src/przerwa.html z obrazkami z assets/przerwa wklejonymi do środka → dist/przerwa.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
let html = readFileSync('src/przerwa.html', 'utf8');
html = html.replace(/\{\{IMG_(\w+)\}\}/g, (_, k) => 'data:image/webp;base64,' + readFileSync(`assets/przerwa/${k}.webp`).toString('base64'));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/przerwa.html', html);
console.log(`dist/przerwa.html gotowa (${Math.round(html.length / 1024)} KB)`);
