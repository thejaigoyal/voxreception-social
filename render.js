const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const outDir = process.argv[3];
const only = process.argv[4];
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\n/g,'<br>');
function html(slide, i, n) {
  const last = i === n - 1;
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500&family=JetBrains+Mono:wght@500&display=block" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1350px;background:#0A0B0F;color:#F4F4F0;font-family:Inter,sans-serif;position:relative;overflow:hidden}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:90px 90px}
.glow{position:absolute;width:900px;height:900px;right:-380px;top:-380px;background:radial-gradient(circle,rgba(212,255,79,.16),transparent 62%)}
.top{position:absolute;top:80px;left:90px;right:90px;display:flex;justify-content:space-between;font-family:'JetBrains Mono',monospace;font-size:24px;letter-spacing:.12em;color:rgba(244,244,240,.62)}
.kicker{color:#D4FF4F}
.main{position:absolute;left:90px;right:90px;top:300px}
h1{font-family:Fraunces,serif;font-weight:500;font-size:${slide.headline.length>60?84:slide.headline.length>38?98:116}px;line-height:1.04;letter-spacing:-.02em}
p{margin-top:56px;font-size:40px;line-height:1.38;color:rgba(244,244,240,.72);max-width:860px}
.bar{position:absolute;left:90px;bottom:250px;width:120px;height:8px;background:#D4FF4F}
.foot{position:absolute;left:90px;right:90px;bottom:90px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.18);padding-top:36px;font-family:'JetBrains Mono',monospace;font-size:24px;letter-spacing:.08em;color:rgba(244,244,240,.62)}
.brand{font-family:Fraunces,serif;font-size:36px;letter-spacing:0;color:#F4F4F0}
.cta{background:#D4FF4F;color:#0A0B0F;padding:16px 26px;font-weight:500}
.dots{display:flex;gap:10px}.dots i{width:12px;height:12px;border:1px solid rgba(244,244,240,.5)}.dots i.on{background:#D4FF4F;border-color:#D4FF4F}
</style></head><body><div class="grid"></div><div class="glow"></div>
<div class="top"><span class="kicker">${esc(slide.kicker)}</span><span>${n>1?String(i+1).padStart(2,'0')+' / '+String(n).padStart(2,'0'):''}</span></div>
<div class="main"><h1>${esc(slide.headline)}</h1><p>${esc(slide.body)}</p></div>
<div class="bar"></div>
<div class="foot"><span class="brand">VoxReception</span>${last?'<span class="cta">CALL +1 (859) 724-5646</span>':`<span class="dots">${Array.from({length:n},(_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</span>`}</div>
</body></html>`;
}
function summaryHtml(post) {
  const s = post.slides, first = s[0], lastS = s[s.length - 1];
  const pts = s.slice(1, -1).map(x => `<li><span>${esc(x.kicker)}</span>${esc(x.headline)}</li>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500&family=Inter:wght@400;500&family=JetBrains+Mono:wght@500&display=block" rel="stylesheet">
<style>*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1350px;background:#0A0B0F;color:#F4F4F0;font-family:Inter,sans-serif;position:relative;overflow:hidden}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:90px 90px}
.glow{position:absolute;width:900px;height:900px;right:-380px;top:-380px;background:radial-gradient(circle,rgba(212,255,79,.16),transparent 62%)}
.k{position:absolute;top:80px;left:90px;font-family:'JetBrains Mono',monospace;font-size:24px;letter-spacing:.12em;color:#D4FF4F}
h1{position:absolute;top:170px;left:90px;right:90px;font-family:Fraunces,serif;font-weight:500;font-size:${first.headline.length>45?72:84}px;line-height:1.05;letter-spacing:-.02em}
ul{position:absolute;left:90px;right:90px;top:${first.headline.length>45?560:500}px;list-style:none}
li{border-top:1px solid rgba(255,255,255,.18);padding:30px 0;font-size:38px;line-height:1.3;font-weight:500}
li span{display:block;font-family:'JetBrains Mono',monospace;font-size:20px;letter-spacing:.12em;color:rgba(244,244,240,.55);margin-bottom:10px;font-weight:500}
.foot{position:absolute;left:90px;right:90px;bottom:90px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.18);padding-top:36px}
.brand{font-family:Fraunces,serif;font-size:36px}.cta{background:#D4FF4F;color:#0A0B0F;padding:16px 26px;font-family:'JetBrains Mono',monospace;font-size:24px;letter-spacing:.08em}
</style></head><body><div class="grid"></div><div class="glow"></div>
<div class="k">${esc(first.kicker)}</div><h1>${esc(first.headline)}</h1><ul>${pts}</ul>
<div class="foot"><span class="brand">VoxReception</span><span class="cta">CALL +1 (859) 724-5646</span></div></body></html>`;
}
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  for (const post of data.posts) {
    if (only && post.id !== only) continue;
    const dir = path.join(outDir, post.id); fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < post.slides.length; i++) {
      await page.setContent(html(post.slides[i], i, post.slides.length), { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(dir, `slide-${i+1}.jpg`), type: 'jpeg', quality: 90 });
    }
    // LinkedIn summary card: every slide's key point on one image
    await page.setContent(summaryHtml(post), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(dir, 'summary.jpg'), type: 'jpeg', quality: 90 });
    // Slideshow video (4:5): ~3s per slide with a short crossfade and a slow push-in, so the picture moves from the very first frame.
    // Static slides read as an ad and were skipped within 3 seconds by 77-100% of Instagram viewers (Dec 2026 audit).
    const n = post.slides.length, d = 3.0, f = 0.4, fps = 30, frames = Math.round(d * fps);
    const inputs = post.slides.map((_, i) => `-loop 1 -framerate ${fps} -t ${d} -i ${path.join(dir, `slide-${i+1}.jpg`)}`).join(' ');
    let chain = '';
    for (let i = 0; i < n; i++) chain += `[${i}:v]scale=1188:1485,zoompan=z='1.0+0.05*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1350:fps=${fps},setsar=1[z${i}];`;
    let last = '[z0]', off = 0;
    for (let i = 1; i < n; i++) { off += d - f; chain += `${last}[z${i}]xfade=transition=slideleft:duration=${f}:offset=${off.toFixed(2)}[v${i}];`; last = `[v${i}]`; }
    const filter = `${chain}${last}format=yuv420p[out]`;
    require('child_process').execSync(`ffmpeg -y -loglevel error ${inputs} -filter_complex "${filter}" -map "[out]" -r ${fps} -c:v libx264 -preset medium -crf 20 -movflags +faststart ${path.join(dir, 'slideshow.mp4')}`);
    // 9:16 Reel version for Instagram and Facebook Reels: the 4:5 slideshow centred on the slide background colour.
    // Music: if assets/music/bed.mp3 (or .m4a) exists it is mixed in; otherwise the track is silent and the runbook adds the music bed before publishing.
    const bed = ['assets/music/bed.mp3', 'assets/music/bed.m4a'].map((b) => path.join(__dirname, b)).find((b) => fs.existsSync(b));
    const audioIn = bed ? `-stream_loop -1 -i ${bed}` : '-f lavfi -i anullsrc=r=48000:cl=stereo';
    const audioMap = bed ? '-map 1:a -af "afade=t=out:st=' + (n * d - (n - 1) * f - 1).toFixed(2) + ':d=1"' : '-map 1:a';
    require('child_process').execSync(`ffmpeg -y -loglevel error -i ${path.join(dir, 'slideshow.mp4')} ${audioIn} -vf "pad=1080:1920:0:285:color=0x0A0B0F,format=yuv420p" -map 0:v ${audioMap} -shortest -r ${fps} -c:v libx264 -preset medium -crf 20 -c:a aac -movflags +faststart ${path.join(dir, 'reel.mp4')}`);
    console.log('rendered', post.id, post.slides.length);
  }
  await browser.close();
})();
