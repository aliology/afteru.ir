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

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/legacy-assets/crypto.js";
    script.dataset.afteruLegacyCrypto = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("ماژول رمزنگاری گفتگو بارگذاری نشد."));
    document.head.appendChild(script);
  });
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
