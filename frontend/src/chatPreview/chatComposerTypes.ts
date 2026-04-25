import type {
  ChangeEvent,
  Dispatch,
  FormEvent,
  KeyboardEvent,
  MutableRefObject,
  SetStateAction
} from "react";
import type { MigrationChatMessageRow } from "@afteru/shared";

export type ChatComposerAppendSentRow = (row: MigrationChatMessageRow) => Promise<void>;

export interface ChatComposerUiController {
  attachmentInputRef: MutableRefObject<HTMLInputElement | null>;
  clearSelectedAttachment: () => void;
  closeStickerPicker: () => void;
  composerRef: MutableRefObject<HTMLTextAreaElement | null>;
  focusComposer: () => void;
  handleAttachmentButtonClick: () => void;
  handleAttachmentChange: (event: ChangeEvent<HTMLInputElement>) => void;
  insertStickerAtCursor: (emoji: string) => void;
  isStickerPickerOpen: boolean;
  selectedAttachment: File | null;
  selectedAttachmentPreviewUrl: () => string;
  toggleStickerPicker: () => void;
}

export interface ChatComposerSubmitController {
  appendSentRow: ChatComposerAppendSentRow;
  handleComposerSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  isOptimizingImage: boolean;
  isSending: boolean;
  setIsSending: Dispatch<SetStateAction<boolean>>;
  setUploadProgress: Dispatch<SetStateAction<number>>;
  uploadProgress: number;
}

export interface VoiceMessageRecorderController {
  beginVoiceRecording: () => Promise<void>;
  finishVoiceRecording: (options?: { discard?: boolean; autoSend?: boolean }) => Promise<void>;
  isAutoSendingVoice: boolean;
  isRecordingVoice: boolean;
  isUploadingVoice: boolean;
  isVoiceCapturePending: boolean;
  recordingDurationMs: number;
}

export interface ChatComposerController {
  attachmentInputRef: MutableRefObject<HTMLInputElement | null>;
  clearComposerError: () => void;
  clearSelectedAttachment: () => void;
  closeStickerPicker: () => void;
  composerError: string;
  composerRef: MutableRefObject<HTMLTextAreaElement | null>;
  composerText: string;
  finishVoiceRecording: (options?: { discard?: boolean; autoSend?: boolean }) => Promise<void>;
  focusComposer: () => void;
  handleAttachmentButtonClick: () => void;
  handleAttachmentChange: (event: ChangeEvent<HTMLInputElement>) => void;
  handleComposerKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  handleComposerSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handlePrimaryComposerAction: () => void;
  insertStickerAtCursor: (emoji: string) => void;
  isComposerBusy: boolean;
  isOptimizingImage: boolean;
  isAutoSendingVoice: boolean;
  isRecordingVoice: boolean;
  isSending: boolean;
  isStickerPickerOpen: boolean;
  isUploadingVoice: boolean;
  isVoiceCapturePending: boolean;
  recordingDurationMs: number;
  selectedAttachment: File | null;
  selectedAttachmentPreviewUrl: () => string;
  setComposerText: (value: string) => void;
  shouldShowVoiceRecorderTrigger: boolean;
  toggleStickerPicker: () => void;
  uploadActivityText: string;
  uploadProgress: number;
}
