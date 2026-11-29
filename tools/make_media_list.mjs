// assets/voice, assets/art 안의 파일 목록을 assets/media.json으로 정리
import fs from 'fs';
const ls = (d, ext) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort() : []);
const m = { voice: ls('assets/voice', '.mp3'), art: ls('assets/art', '.webp') };
fs.writeFileSync('assets/media.json', JSON.stringify(m));
console.log(`voice ${m.voice.length}, art ${m.art.length}`);
