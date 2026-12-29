"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

import { SegmentedControl } from "@/components/ui/segmented-control";
import { PREVIEW_CHANGED } from "@/lib/public-page/preview-message";

/** The window each preview shows the page in, in CSS pixels. */
const WINDOWS = { screen: { label: "Screen", width: 1240 }, phone: { label: "Phone", width: 390 } } as const;
type Window = keyof typeof WINDOWS;

export type PagePreviewHandle = { /** Something was saved: draw the page again. */ changed: () => void };

/**
 * The page as it would be published, in a frame as wide as a visitor's
 * window and shrunk to fit: its layout depends on that width, and the user's
 * CSS stays in the frame.
 */
export function PagePreview({ profileId, ref }: { profileId: string; ref?: Ref<PagePreviewHandle> }) {
  const [shown, setShown] = useState<Window>("screen");
  const area = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });

  useImperativeHandle(ref, () => ({ changed: () => frame.current?.contentWindow?.postMessage(PREVIEW_CHANGED, window.location.origin) }), []);

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const measure = () => setRoom({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { width } = WINDOWS[shown];
  const scale = room.width ? Math.min(1, room.width / width) : 1;
  return (
    <div className="flex min-w-0 flex-[999_1_480px] flex-col bg-canvas px-7 pt-7 pb-10">
      <div className="sticky top-[124px] flex h-[calc(100dvh-152px)] min-h-[420px] flex-col gap-4">
        <div className="flex items-center justify-between gap-3 text-meta text-muted">
          <span>Preview</span>
          <SegmentedControl<Window> aria-label="Preview as" size="sm" value={shown} onValueChange={setShown} options={(Object.keys(WINDOWS) as Window[]).map((value) => ({ value, label: WINDOWS[value].label }))} />
        </div>
        <div ref={area} className="flex min-h-0 flex-1 justify-center overflow-hidden">
          <div className="overflow-hidden rounded-card border border-line-card bg-card shadow-page" style={{ width: width * scale, height: room.height || "100%" }}>
            <iframe
              ref={frame}
              src={`/page-preview/${profileId}`}
              title="Preview of your public page"
              className="origin-top-left border-0"
              style={{ width, height: room.height ? room.height / scale : "100%", transform: `scale(${scale})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
