// Renders the app icon SVG to PNGs with the pre-installed Chromium.
import { chromium } from 'playwright';
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#0B0C0E"/>
<g transform="translate(${pad} ${pad}) scale(${(512 - 2 * pad) / 512})">
<rect x="56" y="56" width="400" height="400" rx="96" fill="#15171A" stroke="#23262B" stroke-width="6"/>
<path d="M150 200v112M362 200v112M118 228v56M394 228v56M150 256h212" stroke="#C6FF3D" stroke-width="30" stroke-linecap="round" fill="none"/>
<text x="256" y="400" text-anchor="middle" font-family="-apple-system,Helvetica,Arial,sans-serif" font-weight="800" font-size="56" letter-spacing="6" fill="#F2F3F5">HQ</text>
</g></svg>`;
const out = [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['apple-touch-icon.png', 180, 0], ['maskable-512.png', 512, 56]];
const b = await chromium.launch();
const p = await b.newPage();
for (const [name, size, pad] of out) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>html,body{margin:0}</style><div style="width:${size}px;height:${size}px">${svg(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}</div>`);
  await p.screenshot({ path: `public/icons/${name}`, omitBackground: false });
}
await b.close();
