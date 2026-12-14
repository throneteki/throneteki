// The width comes from --tool-size, set beside the bar's height, rather than from aspect-square alone: WebKit before
// iOS 26 shrinks a full-height square button in a zoomed bar to its icon's width
export const toolButtonClass = 'aspect-square h-full w-(--tool-size) min-w-0 rounded-none';
