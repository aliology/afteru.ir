import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { installSiteNotificationsRuntime } from "./preview/siteNotifications";
import "./tailwind-lite.css";
import "./styles.css";

installSiteNotificationsRuntime();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
