import { createRoot } from "react-dom/client";
import { PhoneLogin } from "../../handoff/phone-login/PhoneLogin";

// Demo:真实组件,假后端(发送/验证都成功,redirect 指向锚点避免跳走)。
createRoot(document.getElementById("root")!).render(
  <PhoneLogin
    demoCode="123456"
    sendCode={async () => ({ ok: true })}
    verifyCode={async () => ({ ok: true })}
    redirectTo="#"
  />,
);
