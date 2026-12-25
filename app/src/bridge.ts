/* Where the stage sits on the page, in pixels. The 3D scene covers the whole window and moves its
   record there, so opening or closing the song list never resizes the canvas. */
export const stageBox = { x: 0, y: 0, w: 0, h: 0, changed: () => {} };

/** Tracks whether the pointer is currently over a 3D turntable/record/sleeve mesh so empty-space hover effects yield immediately. */
export const stageHover = { overDeck: false };

export function reportStage(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  stageBox.x = r.left;
  stageBox.y = r.top;
  stageBox.w = r.width;
  stageBox.h = r.height;
  stageBox.changed();
}
