import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { installSiteNotificationsRuntime } from "./preview/siteNotifications";
import "./tailwind-lite.css";
import "./styles.css";

async function loadLegacyCryptoRuntime() {
  if (window.ChatCrypto) {
    return;
  }

  // PHP preview pages expose the original asset directly, while the Node
  // server exposes the same file through /legacy-assets. Try the host-native
  // path first and retain the other path as a deployment-safe fallback.
  const scriptSources = window.AfteruMigrationConfig
    ? ["/assets/crypto.js", "/legacy-assets/crypto.js"]
    : ["/legacy-assets/crypto.js", "/assets/crypto.js"];

  for (const source of scriptSources) {
    try {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = source;
        script.async = true;
        script.dataset.afteruLegacyCrypto = "true";
        script.onload = () => resolve();
        script.onerror = () => {
          script.remove();
          reject(new Error("CRYPTO_SCRIPT_LOAD_FAILED"));
        };
        document.head.appendChild(script);
      });
      if (window.ChatCrypto) {
        return;
      }
    } catch {
      // Try the compatible route used by the other server stack.
    }
  }

  throw new Error("ماژول رمزنگاری گفتگو بارگذاری نشد.");
}

async function bootstrapApplication() {
  await loadLegacyCryptoRuntime();
  installSiteNotificationsRuntime();

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void bootstrapApplication().catch((error) => {
  const root = document.getElementById("root");
  if (root) {
    root.setAttribute("role", "alert");
    root.textContent = error instanceof Error ? error.message : "برنامه شروع نشد.";
  }
});
