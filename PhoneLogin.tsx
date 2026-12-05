/**
 * PhoneLogin — 手机号 + 短信验证码登录页（按 Tomorrow Windows 登录设计稿实现,国内版）
 *
 * 独立、可交接：不引用项目里的任何登录/session 模块。
 * 接入方通过 props 注入两个函数即可接入自己的登录 API（见 README.md）。
 *
 * 资源（assets/ 目录,需一并拷贝）：
 *   pass-wordmark.png  — "Pass" 品牌 logo
 *   mascot-star/ghost/cat/cloud.png、hero-blue.png — 背景漂浮装饰(每种吉祥物各 1 个)
 *   slide-trip/todos/report.png — 标题轮播小图标
 *   pass-star.mjs      — 标题 3D 星星渲染引擎（从设计稿原样提取,export mountAvatar）
 *
 * 依赖：react。样式见 PhoneLogin.css。
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import "./PhoneLogin.css";
import wordmarkUrl from "./assets/pass-wordmark-a-blue-violet.png";
import mascotStarUrl from "./assets/mascot-star.png";
import mascotGhostUrl from "./assets/mascot-ghost.png";
import mascotCatUrl from "./assets/mascot-cat.png";
import mascotCloudUrl from "./assets/mascot-cloud.png";
import heroBlueUrl from "./assets/hero-blue.png";
import slideTripUrl from "./assets/slide-trip.png";
import slideTodosUrl from "./assets/slide-todos.png";
import slideReportUrl from "./assets/slide-report.png";

export interface PhoneLoginProps {
  /** 发送验证码：返回 ok 或错误信息。手机号为 11 位（已去掉 +86/空格/横线）。 */
  sendCode: (phone: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** 校验验证码：返回 ok（进入填写名字引导页）或错误信息。 */
  verifyCode: (input: { phone: string; code: string }) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** 保存引导页填写的名字：返回 ok（跳转 redirectTo）或错误信息。不传则引导页只做展示、保存按钮直接跳过。 */
  saveName?: (name: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** 登录成功后的跳转地址,默认 "/" */
  redirectTo?: string;
  /** 展示"演示验证码"提示（设计稿里的 123456 预览模式）。生产环境不传。 */
  demoCode?: string;
  /** 重发冷却秒数,默认 60 */
  resendSeconds?: number;
  /** 标题轮播文案与配图。默认设计稿四句;图可传 null 表示纯文字。 */
  slides?: { text: string; image?: string | null }[];
  /** 标题第一行:品牌图（默认 Pass logo）+ 后缀文字 */
  brandMark?: ReactNode;
  /** 品牌图后的文字,默认 "，新成员" */
  headingSuffix?: string;
  /** 底部《用户协议》链接目标;不传则显示为不可点的占位文字 */
  termsHref?: string;
  /** 底部《隐私政策》链接目标;不传则显示为不可点的占位文字 */
  privacyHref?: string;
  /** 窗口控制:任一回调提供时,渲染右上角最小化/最大化/关闭按钮（桌面端接 Electron IPC） */
  onMinimize?: () => void;
  onMaximize?: () => void;
  onClose?: () => void;
}

const DEFAULT_SLIDES = [
  { text: "正式入职" },
  { text: "安排行程", image: slideTripUrl },
  { text: "整理待办", image: slideTodosUrl },
  { text: "拆解报告", image: slideReportUrl },
];
const PHONE_RE = /^1[3-9][0-9]{9}$/;
const CODE_LENGTH = 6;

/** 背景漂浮装饰:每种吉祥物各 1 个(star/ghost/blue/cat/cloud)。 */
const HERO_SPRITES = [
  { cls: "pl-hero-ivory", src: mascotStarUrl },
  { cls: "pl-hero-violet", src: mascotGhostUrl },
  { cls: "pl-hero-blue", src: heroBlueUrl },
  { cls: "pl-hero-pink", src: mascotCatUrl },
  { cls: "pl-hero-cloud", src: mascotCloudUrl },
];

function normalizePhone(raw: string): string {
  return raw.normalize("NFKC").replace(/[\s()-]/g, "").replace(/^\+86/, "");
}

type Step = "phone" | "code" | "name";

export function PhoneLogin({
  sendCode,
  verifyCode,
  saveName,
  redirectTo = "/",
  demoCode,
  resendSeconds = 60,
  slides = DEFAULT_SLIDES,
  brandMark = <img className="pl-wordmark" alt="Pass" draggable={false} src={wordmarkUrl} />,
  headingSuffix = "，AI that gets it done for you",
  termsHref,
  privacyHref,
  onMinimize,
  onMaximize,
  onClose,
}: PhoneLoginProps) {
  const [step, setStep] = useState<Step>("phone");
  const [slide, setSlide] = useState(0);
  const [phone, setPhone] = useState("");
  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LENGTH).fill(""));
  const [phoneError, setPhoneError] = useState("");
  const [codeError, setCodeError] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [nameError, setNameError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const phoneRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);
  const codeBoxRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLSpanElement>(null);
  const starRef = useRef<HTMLSpanElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const resendAt = useRef(0);
  const autoSubmitted = useRef(false);
  const starInstance = useRef<{ followPointer(enabled: boolean): void; destroy(): void } | null>(null);

  // 国内主流:6 位验证码填满自动提交,无需点按钮。用 ref 防重复触发。
  useEffect(() => {
    if (step !== "code") { autoSubmitted.current = false; return; }
    const code = digits.join("");
    if (code.length !== CODE_LENGTH || digits.some((d) => !d) || autoSubmitted.current || busy) return;
    autoSubmitted.current = true;
    void verifyAndAdvance(code);
  }, [digits, step, busy]);

  // 标题轮播(首句 3.6s,其余 2.88s;尊重系统"减少动态效果"设置)
  useEffect(() => {
    if (slides.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => {
      setSlide((s) => (s + 1) % slides.length);
    }, slide === 0 ? 3600 : 2880);
    return () => clearTimeout(timer);
  }, [slide, slides.length]);

  // 重发倒计时
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((resendAt.current - Date.now()) / 1000));
      setRemaining(left);
      if (!left) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [remaining]);

  // 装饰动画可见性:滚出视野时暂停(与设计稿一致)
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    if (!("IntersectionObserver" in window)) { field.setAttribute("data-visible", ""); return; }
    const observer = new IntersectionObserver(([entry]) => field.toggleAttribute("data-visible", entry.isIntersecting), { threshold: .02 });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);

  // 3D 星星:动态加载引擎并挂载;鼠标移动时跟随(与设计稿行为一致)
  useEffect(() => {
    let cancelled = false;
    const host = starRef.current;
    const frame = avatarRef.current;
    if (!host || !frame) return;
    void import("./assets/pass-star.mjs").then(({ mountAvatar }) => {
      if (cancelled) return;
      starInstance.current = mountAvatar(host, {
        body: "star", color: "#0866ff", eyeColor: "#121212",
        size: 93, state: "idle", followPointer: false,
      });
    });
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    function setFollowing(inside: boolean) {
      const following = inside && !reduce.matches;
      if (following) frame!.setAttribute("data-following", "");
      else frame!.removeAttribute("data-following");
      starInstance.current?.followPointer(following);
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !event.isTrusted) return;
      setFollowing(true);
    };
    const onLeave = () => setFollowing(false);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      cancelled = true;
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      starInstance.current?.destroy();
      starInstance.current = null;
    };
  }, []);

  function focusCode(index: number) {
    codeRefs.current[Math.max(0, Math.min(index, CODE_LENGTH - 1))]?.focus();
  }

  function clearCodeError() {
    setInvalid(false);
    setCodeError("");
  }

  function resetCode() {
    setDigits(Array(CODE_LENGTH).fill(""));
    clearCodeError();
    focusCode(0);
  }

  /** 设计稿 enterDigits 逻辑:多字符/整段粘贴从当前格(或满段时从第 0 格)依次填入。 */
  function enterDigits(value: string, index: number) {
    const clean = value.normalize("NFKC").replace(/[^0-9]/g, "").slice(0, CODE_LENGTH);
    clearCodeError();
    if (!clean) {
      setDigits((prev) => prev.map((d, i) => (i === index ? "" : d)));
      return;
    }
    setDigits((prev) => {
      const next = [...prev];
      const start = clean.length === CODE_LENGTH ? 0 : index;
      const end = Math.min(start + clean.length, CODE_LENGTH);
      for (let i = start; i < end; i++) next[i] = clean[i - start];
      return next;
    });
    focusCode(Math.min(index + clean.length, CODE_LENGTH - 1));
  }

  async function submitPhone(event: FormEvent) {
    event.preventDefault();
    setPhoneError("");
    const normalized = normalizePhone(phone);
    if (!PHONE_RE.test(normalized)) {
      setPhoneError("请输入有效的 11 位手机号。");
      phoneRef.current?.focus();
      return;
    }
    setBusy(true);
    const result = await sendCode(normalized);
    setBusy(false);
    if (!result.ok) { setPhoneError(result.error); return; }
    setPhone(normalized);
    setDigits(Array(CODE_LENGTH).fill(""));
    setCodeError("");
    setInvalid(false);
    resendAt.current = Date.now() + resendSeconds * 1000;
    setRemaining(resendSeconds);
    setStep("code");
    requestAnimationFrame(() => focusCode(0));
  }

  /** 校验验证码并进入引导页;自动提交与按钮提交共用。 */
  async function verifyAndAdvance(code: string) {
    if (busy) return;
    setBusy(true);
    const result = await verifyCode({ phone, code });
    setBusy(false);
    if (!result.ok) {
      triggerInvalid(result.error, 0);
      return;
    }
    // 验证码通过 → 进入填写名字引导页(最后一步保存后才跳主应用)
    setNameError("");
    setStep("name");
    requestAnimationFrame(() => nameRef.current?.focus());
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    const code = digits.join("");
    const firstEmpty = digits.findIndex((d) => !d);
    if (code.length !== CODE_LENGTH || firstEmpty !== -1) {
      triggerInvalid("请输入 6 位验证码。", firstEmpty === -1 ? 0 : firstEmpty);
      return;
    }
    await verifyAndAdvance(code);
  }

  /** 引导页:保存名字后进入主应用。名字可留空(跳过),非空时限制长度。 */
  async function submitName(event: FormEvent) {
    event.preventDefault();
    const name = displayName.trim();
    if (name.length > 24) {
      setNameError("名字请控制在 24 个字以内。");
      return;
    }
    setBusy(true);
    if (saveName && name) {
      const result = await saveName(name);
      setBusy(false);
      if (!result.ok) { setNameError(result.error); return; }
    } else {
      setBusy(false);
    }
    window.location.assign(redirectTo);
  }

  /** 错误态:格子集体变红 + 抖动(先移除属性再强制 reflow,保证连续出错也能重播动画)。 */
  function triggerInvalid(message: string, focusIndex: number) {
    const box = codeBoxRef.current;
    if (box) {
      box.removeAttribute("data-invalid");
      void box.offsetWidth;
      box.setAttribute("data-invalid", "");
    }
    setInvalid(true);
    setCodeError(message);
    focusCode(focusIndex);
  }

  async function resend() {
    if (remaining > 0 || busy) return;
    setBusy(true);
    const result = await sendCode(phone);
    setBusy(false);
    if (!result.ok) { setCodeError(result.error); return; }
    resetCode();
    resendAt.current = Date.now() + resendSeconds * 1000;
    setRemaining(resendSeconds);
  }

  return (
    <main className="phone-login" aria-label="手机登录">
      <div className="phone-login__card">
        {/* 窗口控制:桌面端接入方传入 Electron IPC 回调后显示 */}
        {(onMinimize || onMaximize || onClose) && (
          <div className="pl-window-controls" role="group" aria-label="窗口控制">
            <button className="pl-window-minimize" type="button" aria-label="最小化" title="最小化" onClick={onMinimize}>&#xE921;</button>
            <button className="pl-window-maximize" type="button" aria-label="最大化" title="最大化" onClick={onMaximize}>&#xE922;</button>
            <button className="pl-window-close" type="button" aria-label="关闭" title="关闭" onClick={onClose}>&#xE8BB;</button>
          </div>
        )}

        {/* 背景漂浮装饰(与设计稿同源图片 + 点阵遮罩) */}
        <div className="phone-login__field" aria-hidden="true" ref={fieldRef}>
          <div className="phone-login__sprites">
            {HERO_SPRITES.map((sprite, i) => (
              <img key={i} className={`phone-login__sprite ${sprite.cls}`} alt="" src={sprite.src} />
            ))}
          </div>
        </div>

        <div className="phone-login__content" data-step={step}>
          <div className="phone-login__inner">
            <div className="pl-top-logo">{brandMark}</div>
            <h1 className="phone-login__heading">
              <span className="phone-login__heading-first">
                Pass
                <span className="phone-login__avatar" aria-hidden="true" ref={avatarRef}>
                  <span className="phone-login__star-renderer" ref={starRef} />
                </span>
                <span>{headingSuffix}</span>
              </span>
              <span className="phone-login__heading-second" aria-live="off">
                {slides.map((s, i) => (
                  <span key={i} className="phone-login__heading-slide" hidden={i !== slide}>
                    {s.text}
                    {s.image ? <img alt="" width={48} height={48} src={s.image} /> : null}
                  </span>
                ))}
              </span>
            </h1>

            {step === "phone" && (
              <section className="phone-login__step">
                <form onSubmit={(e) => void submitPhone(e)} noValidate>
                  <label className="pl-field">
                    <span className="pl-sr-only">手机号</span>
                    <input
                      ref={phoneRef} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={24}
                      placeholder="Mobile number or email" value={phone}
                      aria-invalid={Boolean(phoneError)} aria-describedby="pl-phone-error"
                      onChange={(e) => { setPhone(e.target.value); setPhoneError(""); }}
                    />
                  </label>
                  <p className="pl-error" id="pl-phone-error" role="alert">{phoneError}</p>
                  <p className="pl-hint">You may receive SMS notifications from us by your mobile number. <a className="pl-details" href="#" onClick={(e) => e.preventDefault()}>Learn more</a></p>
                  <button className="pl-primary" type="submit" disabled={busy}>
                    {busy ? "请稍候…" : "Continue"}
                  </button>
                  <p className="pl-legal">
                    By continuing, you agree to our{" "}
                    {termsHref ? <a className="pl-legal-link" href={termsHref} target="_blank" rel="noreferrer">Terms</a> : <span className="pl-legal-link pl-legal-link--placeholder">Terms</span>}
                    {" "}and{" "}
                    {privacyHref ? <a className="pl-legal-link" href={privacyHref} target="_blank" rel="noreferrer">Privacy Policy</a> : <span className="pl-legal-link pl-legal-link--placeholder">Privacy Policy</span>}
                    .
                  </p>
                </form>
              </section>
            )}

            {step === "code" && (
              <section className="phone-login__step">
                <h2 className="phone-login__step-heading">请输入验证码</h2>
                <form onSubmit={(e) => void submitCode(e)} noValidate>
                  <div className="pl-code-fields" data-invalid={invalid || undefined} ref={codeBoxRef}>
                    {digits.map((digit, i) => (
                      <span className="pl-field pl-code-field" key={i}>
                        <input
                          ref={(el) => { codeRefs.current[i] = el; }}
                          type="text" inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"}
                          maxLength={CODE_LENGTH} value={digit} aria-invalid={invalid || undefined}
                          aria-label={`验证码第 ${i + 1} 位`}
                          onChange={(e) => enterDigits(e.target.value, i)}
                          onFocus={(e) => e.currentTarget.select()}
                          onPaste={(e) => {
                            e.preventDefault();
                            const text = e.clipboardData.getData("text");
                            if (/[0-9]/.test(text.normalize("NFKC"))) enterDigits(text, i);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                              e.preventDefault();
                              focusCode(i + (e.key === "ArrowLeft" ? -1 : 1));
                            }
                            if (e.key === "Backspace" && !digit && i > 0) {
                              e.preventDefault();
                              setDigits((prev) => prev.map((d, j) => (j === i - 1 ? "" : d)));
                              clearCodeError();
                              focusCode(i - 1);
                            }
                          }}
                        />
                      </span>
                    ))}
                  </div>
                  <p className="pl-error" role="alert">{codeError}</p>
                  <button className="pl-primary" type="submit" disabled={busy}>验证并登录</button>
                  <div className="pl-actions">
                    <button className="pl-text" type="button" onClick={() => { setRemaining(0); setStep("phone"); requestAnimationFrame(() => phoneRef.current?.focus()); }}>
                      更换手机号
                    </button>
                    <button className="pl-text" type="button" onClick={() => void resend()} disabled={busy || remaining > 0}>
                      {remaining > 0 ? `${remaining} 秒后重新发送` : "重新发送"}
                    </button>
                  </div>
                  {demoCode ? <p className="pl-note">演示验证码 <b>{demoCode}</b>，不会发送短信</p> : null}
                  <p className="pl-sr-only" role="status" aria-live="polite">
                    {remaining > 0 ? `${remaining} 秒后可重新发送` : "可重新发送验证码"}
                  </p>
                </form>
              </section>
            )}

            {step === "name" && (
              <section className="pl-onboard">
                <form className="pl-onboard-form" onSubmit={(e) => void submitName(e)} noValidate>
                  <label className="pl-field pl-onboard-field">
                    <span className="pl-sr-only">你的名字</span>
                    <input
                      ref={nameRef} type="text" autoComplete="nickname" maxLength={24}
                      placeholder="请输入你的名字" value={displayName}
                      aria-invalid={Boolean(nameError)} aria-describedby="pl-name-error"
                      onChange={(e) => { setDisplayName(e.target.value); setNameError(""); }}
                    />
                  </label>
                  <p className="pl-error" id="pl-name-error" role="alert">{nameError}</p>
                  <button className="pl-primary" type="submit" disabled={busy}>
                    {busy ? "保存中…" : "进入 Tomorrow"}
                  </button>
                  <button className="pl-text pl-onboard-skip" type="button" onClick={() => { setDisplayName(""); setNameError(""); window.location.assign(redirectTo); }}>
                    暂时跳过
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
        <div className="pl-bottom"><button className="pl-learn" type="button">Learn more ↓</button></div>
      </div>
    </main>
  );
}

export default PhoneLogin;
