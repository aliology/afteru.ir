import type {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  MutableRefObject
} from "react";

export interface ChatComposerController {
  attachmentInputRef: MutableRefObject<HTMLInputElement | null>;
  clearComposerError: () => void;
  clearSelectedAttachment: () => void;
  closeStickerPicker: () => void;
  composerError: string;
  composerRef: MutableRefObject<HTMLTextAreaElement | null>;
  composerText: string;
  finishVoiceRecording: (options?: { discard?: boolean }) => Promise<void>;
  focusComposer: () => void;
  handleAttachmentButtonClick: () => void;
  handleAttachmentChange: (event: ChangeEvent<HTMLInputElement>) => void;
  handleComposerKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  handleComposerSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handlePrimaryComposerAction: () => void;
  insertStickerAtCursor: (emoji: string) => void;
  isComposerBusy: boolean;
  isOptimizingImage: boolean;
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
