import { useEffect } from "react";
import type { MigrationRuntimeConfig } from "../migrationTypes";

export function useChatPreviewPageClass(config: MigrationRuntimeConfig | null) {
  useEffect(() => {
    const rootNodes = [document.documentElement, document.body];
    const chatVariantClassNames = ["chat-direct", "chat-group"];

    rootNodes.forEach((node) => {
      chatVariantClassNames.forEach((className) => node.classList.remove(className));
    });

    if (config?.pageKind === "chatPreview") {
      const threadTypeClassName = config.threadType === "group" ? "chat-group" : "chat-direct";
      rootNodes.forEach((node) => {
        node.classList.add(threadTypeClassName);
      });
    }

    return () => {
      rootNodes.forEach((node) => {
        chatVariantClassNames.forEach((className) => node.classList.remove(className));
      });
    };
  }, [config]);
}
