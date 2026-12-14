// Run from the project directory with Node.js. No network or third-party packages.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const read = file => readFileSync(file, 'utf8');
const data = (file, type) => 'data:' + type + ';base64,' + readFileSync(file).toString('base64');
const inlineStyle = file => read(file).replace(/url\(\.\.\/(fonts\/[^)]+\.woff2)\)/g,
  (_, font) => 'url(' + data(join(dirname(file), '..', font), 'font/woff2') + ')');
const offline = read('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) => '<style>' + inlineStyle(file) + '</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, file) =>
    '<script>' + read(file).replace(/<\/script/gi, '<\\/script').replace(/^\/\/# sourceMappingURL=.*$/gm, '') + '</script>')
  .replace(/data-full="(img[^"]+)"/g, (_, file) => 'data-full="' + data(file, 'image/webp') + '"')
  .replace(/src="(img\/[^"]+)"/g, (_, file) => 'src="' + data(file, file.endsWith('.webp') ? 'image/webp' : 'image/jpeg') + '"');
if (/src="(?!data:)|url\(\.\.\//.test(offline)) throw Error('External asset in offline build');
writeFileSync('Памятаем.html', offline);
console.log('Памятаем.html', Buffer.byteLength(offline), 'bytes');
