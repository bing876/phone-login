# PhoneLogin 登录页组件 — 开发接入说明

按《Tomorrow Windows 登录预览》设计稿(**2026-12-02 04:14 最终版**)实现的**独立前端组件**,国内版:仅手机号 + 短信验证码登录。不依赖项目任何现有登录/session 代码,开发只需提供两个登录函数即可接入。

## 文件清单

| 文件 | 说明 |
| --- | --- |
| `PhoneLogin.tsx` | 组件本体(React + TypeScript):手机号 → 6 格验证码,登录成功直接跳转 |
| `PhoneLogin.css` | 全部样式,`.phone-login` / `.pl-` 前缀隔离,不污染项目样式 |
| `assets/pass-wordmark.png` | "Pass" 品牌 logo(748KB,自设计稿提取) |
| `assets/mascot-star/ghost/cat.png` | 背景漂浮装饰大图(共约 2MB) |
| `assets/hero-blue.png` | 蓝色水滴装饰(13KB) |
| `assets/slide-trip/todos/report.png` | 标题轮播小图标 |
| `assets/pass-star.mjs` | 标题 3D 星星渲染引擎(416KB,从设计稿原样提取,ESM) |
| `assets/pass-star.d.mts` | 引擎的 TypeScript 类型声明 |

> 本组件定位:**Web 桌面端登录页**(跑在 Electron 壳内嵌的 Web 页面里)。资源约 3.3MB,打进桌面包没有问题,无需压缩。

## 接入步骤

### 1. 拷贝整个目录
把 `phone-login/` 整个目录(含 `assets/`)拷到组件目录,例如 `src/components/PhoneLogin/`。

### 2. 确保项目支持
- 图片 import:tsconfig `types` 含 `"vite/client"`(Vite 项目默认有)
- 引擎是 `.mjs`,声明文件用 `.d.mts`,无需配置

### 3. 引入组件并传入两个函数

```tsx
import { PhoneLogin } from "./components/PhoneLogin/PhoneLogin";

export function LoginRoute() {
  return (
    <PhoneLogin
      sendCode={async (phone) => {
        const res = await fetch("/api/auth/phone/send", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone }),
        });
        if (res.ok) return { ok: true };
        const body = await res.json().catch(() => ({}));
        return { ok: false as const, error: body.error ?? "发送失败" };
      }}
      verifyCode={async ({ phone, code }) => {
        const res = await fetch("/api/auth/phone/verify", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone, code }),
        });
        if (res.ok) return { ok: true };
        const body = await res.json().catch(() => ({}));
        return { ok: false as const, error: body.error ?? "验证失败" };
      }}
      redirectTo="/"       // 登录成功后跳主应用
      // demoCode="123456" // 仅演示/测试环境打开;生产环境务必注释掉
    />
  );
}
```

### 4. 挂路由

组件是整屏页面,建议单独路由(如 `/login` 或 `/phone`)。项目已有 SPA fallback,无需改服务器。

## Props 说明

| Prop | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `sendCode` | `(phone: string) => Promise<{ok:true}\|{ok:false;error:string}>` | ✅ | 发验证码。phone 已规范化为 11 位(去 +86/空格/横线) |
| `verifyCode` | `(input: {phone, code}) => Promise<{ok:true}\|{ok:false;error:string}>` | ✅ | 校验并登录。返回 ok 后组件跳转 redirectTo |
| `redirectTo` | `string` | — | 登录成功跳转地址,默认 `/` |
| `demoCode` | `string` | — | 演示验证码提示。**生产环境不要传** |
| `resendSeconds` | `number` | — | 重发冷却秒数,默认 60 |
| `slides` | `{text; image?}[]` | — | 标题轮播文案与配图,默认设计稿四句 |
| `brandMark` | `ReactNode` | — | 标题第一行品牌图,默认 Pass logo |
| `headingSuffix` | `string` | — | 品牌图后的文字,默认 "，新成员" |
| `termsHref` / `privacyHref` | `string` | — | 底部合规文案里《用户协议》《隐私政策》的链接;不传则显示为不可点的占位文字(页面就绪后传入即可) |
| `onMinimize` / `onMaximize` / `onClose` | `() => void` | — | 窗口控制按钮回调。**任一传入时才渲染右上角三个按钮**;桌面端接 Electron IPC(以你们壳的 IPC 为准,如 `onClose={() => window.ogb?.window?.close?.()}`) |

## 已实现的设计稿行为(2026-12-05 最新)

- 无边框全屏布局(纯深色 #121212 铺满)、内容垂直居中;背景 6 张漂浮装饰(设计稿原图 + 点阵遮罩 + 滚出视野自动暂停)
- 标题:**Pass logo 图 + 3D 星星(416KB 引擎,可鼠标跟随/眨眼/点击弹跳)+ "，新成员"**;第二行四句轮播(3.6s/2.88s)带小图标
- 手机号:NFKC 规范化、去 +86/空格/横线、`1[3-9]` 校验、错误红框
- 短信通知提示(居中,无"详细了解"按钮,按 2026-12-02 截图要求)
- 底部合规文案:"注册登录即代表已阅读并同意我们的 用户协议 与 隐私政策;未注册的手机号将自动注册"(链接可注入)
- **6 格验证码**:一格一数字、整段粘贴、左右方向键、退格回退、焦点自动跳格;错误时六格集体变红 + 抖动动画;数字用 Segoe UI 等宽字形(西文优先字体栈,避免中文体把数字渲成宋体)
- 验证码步骤不显示手机号;"请输入验证码"标题上下间距均等(视觉居中);重发倒计时 60 秒、更换手机号、演示验证码提示
- 设计重构:3 档灰阶 token(主/次/弱)+ 4px 间距节奏,层级清晰
- 右上角窗口控制按钮(最小化/最大化/关闭,Segoe MDL2 图标、关闭键 hover 红)——行为由回调注入
- 登录成功:无"验证成功"停留页,直接跳 `redirectTo`(按你的确认)
- 无障碍:role=alert、aria-invalid、aria-live、焦点管理、`prefers-reduced-motion` 全动画尊重

## 设计稿未还原项(均经你确认)

1. 登录成功后嵌工作台 iframe → 改为跳转主应用(桌面应用的真实行为)
2. 右上角窗口控制按钮 → UI 已还原;点击行为需接 Electron IPC(传 onMinimize/onMaximize/onClose)

## 已知注意点

- 3D 星星引擎为设计稿原样提取的压缩代码,未做精简;如需 tree-shake 其他角色(ghost/cat/droplet),让开发评估
- 引擎在模块加载时初始化(~416KB JS),组件用动态 `import()` 按需加载,不阻塞首屏
- 手机号正则仅覆盖中国大陆号段(国内版定位,经你确认)
