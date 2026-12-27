// Record the live face from abagraph.com/contact as PNG frames, one folder per clip.
//   node scripts/record_face.js <abagraph>/static/public <fonts dir> <frames dir>
// Needs playwright. Runs on a stepped clock, so clips come out the same every time.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [site, fonts, out] = process.argv.slice(2).map((p) => path.resolve(p));
const FPS = 15;
const STAGE = { x: 0, y: 0, width: 400, height: 370 };
const CLIPS = { hero, eyeroll: act('eyeroll', 2300), shifty: act('shifty', 2200), whistle: act('whistle', 3600), ko };

const CSS = `
@font-face{font-family:Poppins;font-weight:600;src:url(/fonts/Poppins-SemiBold.ttf)}
@font-face{font-family:Poppins;font-weight:700;src:url(/fonts/Poppins-Bold.ttf)}
html,body{background:none!important}
body *{visibility:hidden}.face,.face *{visibility:visible}
.face figcaption,.snd{display:none!important}
.face{position:fixed!important;left:40px;top:56px;padding:0!important;margin:0!important;z-index:99}
.disc{width:300px!important}
.bubble{background:#0b6bcb!important;color:#fff!important;top:-46px!important;right:-52px!important;box-shadow:none!important}
.bubble::after{border-top-color:#0b6bcb!important}
.clip .bubble{display:none}`;

async function open(browser, name, query) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1.6 });
  await page.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    const file = pathname === '/contact' ? `${site}/contact.html`
      : pathname.startsWith('/contact/face/') ? site + pathname
      : pathname.startsWith('/fonts/') ? path.join(fonts, path.basename(pathname)) : null;
    return file ? route.fulfill({ path: file }) : route.abort();
  });
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto(`http://face.test/contact${query}`, { waitUntil: 'load' });
  await page.addStyleTag({ content: CSS });
  await page.evaluate((clip) => {
    document.documentElement.classList.toggle('clip', clip);
    document.querySelector('.bubble b').textContent = 'Pull my face \u2192';
    addEventListener('avatar', (e) => { if (e.detail.type === 'act') window.acting = true; });
    // CSS animations ignore the stepped clock, so move them by hand.
    const age = new Map();
    window.tick = (ms) => document.getAnimations().forEach((a) => {
      if (!age.has(a)) { a.pause(); age.set(a, 0); }
      const t = age.get(a) + ms; age.set(a, t);
      const end = a.effect.getComputedTiming().endTime;
      if (t >= end) a.finish(); else a.currentTime = t;
    });
  }, name !== 'hero');
  await page.evaluate(() => document.fonts.ready);

  let frame = 0;
  const dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  const step = async () => { await page.clock.runFor(1000 / FPS); await page.evaluate((ms) => window.tick(ms), 1000 / FPS); };
  return {
    page, step,
    async record(ms) {
      for (let t = 0; t < ms; t += 1000 / FPS) {
        await step();
        await page.screenshot({ path: path.join(dir, `${String(frame++).padStart(4, '0')}.png`), clip: STAGE, omitBackground: true });
      }
    },
    async untilAct() {
      for (let i = 0; i < 400 && !(await page.evaluate(() => window.acting)); i++) await page.clock.runFor(50);
      if (!(await page.evaluate(() => window.acting))) throw new Error(`${name}: act never started`);
    },
  };
}

// Images load in real time, so let the late ones arrive before recording needs them.
async function settle(s) { await s.page.clock.runFor(1600); await s.page.waitForTimeout(1500); }

async function knockOut(s) {
  for (let i = 0; i < 3; i++) {
    await s.page.evaluate(() => {
      const d = document.getElementById('disc').getBoundingClientRect(), f = document.getElementById('face').getBoundingClientRect();
      const g = document.getElementById('ghost');
      g.style.transform = `translate(${d.left - f.left + d.width / 2 - 14}px,${d.top - f.top + d.height * 0.52 - 6}px)`;
      g.classList.add('on');
      document.getElementById('hit').click();
    });
    await s.record(330);
    await s.page.evaluate(() => document.getElementById('ghost').classList.remove('on'));
    await s.record(130);
  }
  await s.record(3000);
}

async function hero(browser) {
  const s = await open(browser, 'hero', '?act=fly');
  await s.page.waitForTimeout(500);
  await s.record(3900); // smile, then the hand pulls his cheek
  await settle(s);
  await s.untilAct();
  await s.record(7000); // the fly
  await knockOut(s);
}

function act(name, ms) {
  return async (browser) => {
    const s = await open(browser, name, `?act=${name}`);
    await settle(s);
    await s.untilAct();
    await s.record(ms);
  };
}

async function ko(browser) {
  const s = await open(browser, 'ko', '?act=eyeroll');
  await settle(s);
  await s.page.clock.runFor(2500);
  await knockOut(s);
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(Object.values(CLIPS).map((clip) => clip(browser)));
  await browser.close();
})();
