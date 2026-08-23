import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const composerSource = await readFile(resolve(root, "frontend/src/chatPreview/ChatPreviewComposer.tsx"), "utf8");
const composerHookSource = await readFile(resolve(root, "frontend/src/chatPreview/useChatComposer.ts"), "utf8");
const composerUiSource = await readFile(resolve(root, "frontend/src/chatPreview/useChatComposerUi.ts"), "utf8");
const voiceSource = await readFile(resolve(root, "frontend/src/chatPreview/useVoiceMessageRecorder.ts"), "utf8");
const stylesSource = await readFile(resolve(root, "frontend/src/styles.css"), "utf8");

for (const requiredClass of [
  "migrationChatComposer",
  "migrationComposerInput",
  "migrationComposerButton",
  "migrationComposerSendButton",
  "migrationStickerBackdrop",
  "migrationStickerPicker",
  "migrationVoiceModal"
]) {
  assert(composerSource.includes(requiredClass), `React chat composer is missing ${requiredClass}`);
}

assert(stylesSource.includes(".migrationChatForm") && stylesSource.includes("pointer-events: none"), "composer form interaction contract changed");
assert(stylesSource.includes(".migrationChatComposer") && stylesSource.includes("pointer-events: auto"), "composer controls do not restore pointer events");

for (const [label, source] of [
  ["composer component", composerSource],
  ["composer hook", composerHookSource],
  ["composer UI hook", composerUiSource],
  ["voice recorder", voiceSource]
]) {
  assert(!source.includes("errorMessage"), `${label} still locks sending controls to a message-fetch error`);
}

console.log("React composer interaction contract checks passed.");
