// Generates build/icon.png (1024), build/icon.ico (multi-size) and src/assets/tray.png from vector art.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.mkdirSync(path.join(root, 'src', 'assets'), { recursive: true });

const DEFS = `
  <radialGradient id="gHead" cx="38%" cy="28%" r="85%"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f4f5f8"/><stop offset=".85" stop-color="#e2e4ea"/><stop offset="1" stop-color="#cfd2da"/></radialGradient>
  <linearGradient id="gVisor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2f38"/><stop offset=".45" stop-color="#101217"/><stop offset="1" stop-color="#050608"/></linearGradient>
  <radialGradient id="gBall" cx="34%" cy="30%" r="75%"><stop offset="0" stop-color="#ffd7ad"/><stop offset=".3" stop-color="#ff9a3d"/><stop offset=".75" stop-color="#f06a12"/><stop offset="1" stop-color="#b84605"/></radialGradient>
  <linearGradient id="gStick" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a7acb6"/><stop offset=".45" stop-color="#f1f2f5"/><stop offset="1" stop-color="#9196a1"/></linearGradient>
  <radialGradient id="gEar" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fafbfc"/><stop offset="1" stop-color="#b9bdc6"/></radialGradient>
  <filter id="fGlow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur in="SourceAlpha" stdDeviation="3.2" result="b"/><feFlood flood-color="#86d6ff"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="fShadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity=".45"/></filter>
  <linearGradient id="gBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2e38"/><stop offset="1" stop-color="#0c0d11"/></linearGradient>
  <radialGradient id="gBgGlow" cx="50%" cy="38%" r="60%"><stop offset="0" stop-color="#ff8a2a" stop-opacity=".22"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient>
`;

// head in a 200x180 box (viewBox units)
const HEAD = `
  <rect x="97" y="27" width="6" height="30" rx="3" fill="url(#gStick)"/>
  <circle cx="100" cy="22" r="11" fill="url(#gBall)"/>
  <ellipse cx="96.2" cy="17.8" rx="4" ry="2.8" fill="#fff" opacity=".75"/>
  <circle cx="28" cy="112" r="11.5" fill="url(#gEar)"/><circle cx="28" cy="112" r="5" fill="#c9ccd4"/>
  <circle cx="172" cy="112" r="11.5" fill="url(#gEar)"/><circle cx="172" cy="112" r="5" fill="#c9ccd4"/>
  <rect x="30" y="52" width="140" height="114" rx="48" fill="url(#gHead)"/>
  <ellipse cx="84" cy="65" rx="26" ry="6.5" fill="#fff" opacity=".85"/>
  <rect x="50" y="82" width="100" height="53" rx="26.5" fill="url(#gVisor)"/>
  <g filter="url(#fGlow)" fill="#f2faff">
    <rect x="75.5" y="96" width="13" height="26" rx="6.5"/>
    <rect x="111.5" y="96" width="13" height="26" rx="6.5"/>
  </g>`;

const appIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>${DEFS}</defs>
  <rect x="64" y="64" width="896" height="896" rx="200" fill="url(#gBg)"/>
  <rect x="64" y="64" width="896" height="896" rx="200" fill="url(#gBgGlow)"/>
  <g filter="url(#fShadow)" transform="translate(152 170) scale(3.6)">${HEAD}</g>
</svg>`;

const trayIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="18 8 164 164">
  <defs>${DEFS}</defs>${HEAD}
</svg>`;

function ico(pngs) {
  // ICO container with embedded PNGs (supported since Windows Vista)
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach(({ size, buf }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2); dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(buf.length, o + 8); dir.writeUInt32LE(offset, o + 12);
    offset += buf.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.buf)]);
}

(async () => {
  const big = await sharp(Buffer.from(appIcon), { density: 144 }).resize(1024, 1024).png().toBuffer();
  fs.writeFileSync(path.join(root, 'build', 'icon.png'), big);
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngs = await Promise.all(sizes.map(async (size) => ({ size, buf: await sharp(big).resize(size, size).png().toBuffer() })));
  fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico(pngs));
  const tray = await sharp(Buffer.from(trayIcon), { density: 300 }).resize(64, 64).png().toBuffer();
  fs.writeFileSync(path.join(root, 'src', 'assets', 'tray.png'), tray);
  console.log('icons written');
})();
