// 下拉选择菜单 / 悬浮下拉菜单：默认下方居中；用可视视口和实测尺寸自动避让，不写死业务位置。
export type FloatingRect = Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function placeFloatingPanel(
    anchor: FloatingRect,
    viewport: FloatingRect,
    width: number,
    height: number,
    gutter = 8,
) {
    const minX = viewport.left + gutter;
    const maxX = Math.max(minX, viewport.right - gutter - width);
    const center = (anchor.left + anchor.right - width) / 2;
    let align: "center" | "start" | "end" = "center";
    let left = center;

    if (center < minX) {
        left = anchor.left;
        align = "start";
    } else if (center > maxX) {
        left = anchor.right - width;
        align = "end";
    }

    left = clamp(left, minX, maxX);

    const below = Math.max(0, viewport.bottom - gutter - (anchor.bottom + gutter));
    const above = Math.max(0, anchor.top - gutter - (viewport.top + gutter));
    const side = height > below && above > below ? "top" : "bottom";
    const maxHeight = side === "top" ? above : below;

    const top =
        side === "top" ? anchor.top - gutter - Math.min(height, maxHeight) : anchor.bottom + gutter;

    return { left, top, side, align, maxHeight, gap: gutter };
}

// 自定义锚定浮层：同一 ShadowRoot 的顶层面板共享滚动、缩放和尺寸监听。
export function followPanel(trigger: HTMLElement, menu: HTMLElement, dismiss: () => void) {
    const events = new AbortController();
    const viewport = window.visualViewport;

    const update = () => {
        const rect = trigger.getBoundingClientRect();
        const left = viewport?.offsetLeft ?? 0;
        const top = viewport?.offsetTop ?? 0;
        const width = viewport?.width ?? document.documentElement.clientWidth;
        const height = viewport?.height ?? window.innerHeight;
        const bounds = { left, top, right: left + width, bottom: top + height };

        if (
            !rect.width ||
            !rect.height ||
            rect.bottom <= top ||
            rect.top >= bounds.bottom ||
            rect.right <= left ||
            rect.left >= bounds.right
        ) {
            queueMicrotask(() => {
                if (!events.signal.aborted) dismiss();
            });

            return;
        }

        const maxWidth = Math.max(0, width - 16);

        Object.assign(menu.style, {
            position: "fixed",
            inset: "auto",
            margin: "0",
            boxSizing: "border-box",
            minInlineSize: Math.min(rect.width, maxWidth) + "px",
            maxInlineSize: maxWidth + "px",
        });

        const place = placeFloatingPanel(
            rect,
            bounds,
            menu.offsetWidth,
            menu.scrollHeight + menu.offsetHeight - menu.clientHeight,
        );

        menu.style.maxBlockSize = place.maxHeight + "px";
        menu.style.left = place.left + "px";
        menu.style.top = place.top + "px";
    };

    const resize = new ResizeObserver(update);
    resize.observe(trigger);
    resize.observe(menu);

    for (const target of [window, viewport, trigger.getRootNode()]) {
        for (const name of ["resize", "scroll"]) {
            target?.addEventListener(name, update, {
                capture: true,
                passive: true,
                signal: events.signal,
            });
        }
    }

    update();

    return () => {
        resize.disconnect();
        events.abort();
    };
}
