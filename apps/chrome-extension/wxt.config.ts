import { defineConfig } from "wxt";

const managed = process.env.NAVIA_MANAGED_BUILD === "1";
const icons = Object.fromEntries([16, 20, 24, 32, 48, 64, 128, 256].map(size => [size, `icons/navia-${size}.png`]));

export default defineConfig({
  outDir: "chrome-mv3-unpacked",
  outDirTemplate: ".",
  vite: () => ({
    define: {
      __NAVIA_MANAGED_BUILD__: JSON.stringify(managed),
      __NAVIA_E2E_BRIDGE__: JSON.stringify(process.env.NAVIA_E2E_BRIDGE === "1")
    }
  }),
  manifest: {
    name: "Navia",
    icons,
    ...(managed ? { key: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsnGdjHulM+IxdVmRBOKEMcqcHl2C3XgnHDwFc21mZPwpTgYF7ypWlZV1aUBIzGqkKSmt0pZE2QHAl3Kek10EBoYrTpt/0ZyrlD2OUZ42TG3EOBJ7REC/IFBCkn/YjUkctjCHvXCDlRVjXVXTDpBfVujveuOHe95ctjjHMojWM0m8BcM2K7q6yyPfO4AdjjOGYjPLUq3n3+QpWgLOJISHYb2NMwlr2VhlkfsGhDr2dt5wPPwfI1gSoa5Ba0+sAnb7KUrQOWydefa6xfBpzaWbNufYUBGpcV0D9TwB+Ssi+TgshBl0wJ/Z2H2Rn0YIo98SsffXAk2ork2ev8E1g7aK3QIDAQAB" } : {}),
    description: "In-page companion reading with a local headless runtime.",
    version: "0.1.0",
    permissions: ["activeTab", "offscreen", "scripting", "sidePanel", "storage", "tabCapture", "tabs", ...(managed ? ["nativeMessaging" as const] : [])],
    optional_permissions: ["cookies"],
    host_permissions: ["http://127.0.0.1:17861/*", "http://localhost:17861/*"],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'; connect-src 'self' http://127.0.0.1:17861 http://localhost:17861 ws://127.0.0.1:17861 ws://localhost:17861"
    },
    optional_host_permissions: ["https://*.bilibili.com/*"],
    action: {
      default_icon: icons,
      default_title: "打开 Navia"
    },
    commands: {
      _execute_action: {
        suggested_key: {
          default: "Alt+Shift+N",
          mac: "Alt+Shift+N"
        },
        description: "Open Navia"
      },
      "open-navia-sidepanel": {
        suggested_key: {
          default: "Ctrl+Shift+Y",
          mac: "Ctrl+Shift+Y"
        },
        description: "Open Navia Side Panel"
      }
    },
    side_panel: {
      default_path: "sidepanel.html"
    },
    web_accessible_resources: [
      {
        resources: [...(managed ? [] : ["sidepanel.html"]), "mermaid-renderer.html", "assets/*", "chunks/*"],
        matches: ["https://www.bilibili.com/*"]
      }
    ]
  }
});
