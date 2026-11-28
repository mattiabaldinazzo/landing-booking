/*
  Immagini: ridimensiona e converte in WebP le foto di content/foto con sharp (unica dipendenza della build).
  - una versione per ogni larghezza di config.sito.immagini.larghezze (mai ingrandita);
  - qualita' che scende finche' il file sta sotto pesoMaxKb;
  - cache in .cache/img: una foto gia' elaborata con le stesse impostazioni non si rifa'.
  Perche' solo WebP: e' letto da tutti i browser in uso e il kit grafico vuole <img> diretti (niente <picture>).
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

export async function createImagePipeline({ srcDir, outDir, cacheDir, widths, maxKb }) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  const done = new Map();

  async function processFile(file) {
    if (done.has(file)) return done.get(file);
    const src = path.join(srcDir, file);
    const buf = fs.readFileSync(src);
    const hash = crypto.createHash('sha256').update(buf).update(JSON.stringify({ widths, maxKb, v: 2 })).digest('hex').slice(0, 10);
    const meta = await sharp(buf).rotate().metadata();
    const W = meta.autoOrient ? meta.autoOrient.width : meta.width;
    const H = meta.autoOrient ? meta.autoOrient.height : meta.height;
    const base = file.replace(/\.[a-z]+$/i, '');
    const list = [...new Set(widths.filter((w) => w <= W).concat(widths.some((w) => w > W) ? [W] : []))].sort((a, b) => a - b);
    const out = [];
    for (const w of list) {
      const name = `${base}-${w}-${hash}.webp`;
      const cached = path.join(cacheDir, name);
      if (!fs.existsSync(cached)) {
        let q = 78;
        let data;
        do {
          data = await sharp(buf).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: q, effort: 5 }).toBuffer();
          q -= 6;
        } while (data.length > maxKb * 1024 && q >= 40);
        if (data.length > maxKb * 1024) console.warn(`  attenzione: ${name} pesa ${Math.round(data.length / 1024)} KB, oltre il limite di ${maxKb} KB`);
        fs.writeFileSync(cached, data);
      }
      fs.copyFileSync(cached, path.join(outDir, name));
      out.push({ w, h: Math.round((H * w) / W), name, bytes: fs.statSync(cached).size });
    }
    const info = { width: W, height: H, versions: out };
    done.set(file, info);
    return info;
  }

  // Immagine per la condivisione (og:image): 1200x630 JPEG
  async function share(file, outFile) {
    const data = await sharp(path.join(srcDir, file)).rotate().resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
    fs.writeFileSync(outFile, data);
  }

  return { processFile, share };
}
