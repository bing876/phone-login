// 录制 PhoneLogin 前端效果:自动演示 7 秒交互,CDP screencast 收帧。
import { createRequire } from "node:module";
const require = createRequire("C:/Users/bing/.workbuddy/binaries/node/workspace/node_modules/");
const puppeteer = require("puppeteer-core");
import { mkdirSync } from "node:fs";

const OUT_DIR = "C:/Users/bing/WorkBuddy/2026-12-02-01-59-04/handoff/phone-login/demo/frames";
const URL = "http://127.0.0.1:8765/index.html";
const DURATION_MS = 7000;

mkdirSync(OUT_DIR, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--force-color-profile=srgb", "--hide-scrollbars"],
  defaultViewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
});

const page = await browser.newPage();
const cdp = await page.createCDPSession();

const frames = [];
let capturing = true;
cdp.on("Page.screencastFrame", async (ev) => {
  if (!capturing) return;
  frames.push({ data: ev.data, ts: ev.metadata.timestamp });
  try { await cdp.send("Page.screencastFrameAck", { sessionId: ev.sessionId }); } catch {}
});

await page.goto(URL, { waitUntil: "networkidle0", timeout: 30000 });

// 开始录制后按时间轴演示
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, everyNthFrame: 1 });
const t0 = Date.now();
const elapsed = () => Date.now() - t0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const at = async (targetMs, fn) => { const wait = targetMs - elapsed(); if (wait > 0) await sleep(wait); await fn(); };

const phoneInput = await page.waitForSelector("input[type=tel]", { visible: true });

// 1.3s:开始输入手机号(逐字,展示输入态)
await at(1300, async () => {
  await phoneInput.focus();
  await phoneInput.type("13800138000", { delay: 130 });
});

// 3.4s:点击登录 → 验证码页
await at(3400, async () => {
  await page.click("button.pl-primary");
});

// 4.2s 起:逐格输入验证码 123456
await at(4200, async () => {
  await page.waitForSelector("input[aria-label^='验证码第']", { visible: true });
  await page.focus("input[aria-label='验证码第 1 位']");
  for (const d of "123456") {
    await page.keyboard.type(d, { delay: 60 });
    await sleep(300);
  }
});

// 等满 7 秒停止
const remain = DURATION_MS - elapsed();
if (remain > 0) await sleep(remain);
capturing = false;
try { await cdp.send("Page.stopScreencast"); } catch {}

// 写帧文件,文件名带时间戳供重采样
let i = 0;
for (const f of frames) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`${OUT_DIR}/f${String(i++).padStart(5, "0")}_${f.ts.toFixed(3)}.jpg`, Buffer.from(f.data, "base64"));
}
console.log(`captured ${frames.length} frames over ${(elapsed() / 1000).toFixed(2)}s`);
await browser.close();
process.exit(0);
