import type { Middleware, RequestContext, ResponseContext, ErrorContext } from "@goauthentik/api";

// 加载反馈：仅记录路由准备期启动的生成客户端请求，刷新和轮询不重播页面动画。
const preparing = new Set<PagePreparation>();

export class PagePreparation {
    pending = 0;
    revision = 0;
    controller = new AbortController();

    constructor() {
        preparing.add(this);
    }

    dispose() {
        this.controller.abort();
        preparing.delete(this);
    }
}

export class PagePreparationMiddleware implements Middleware {
    #requests = new WeakMap<RequestInit, () => void>();

    async pre(context: RequestContext) {
        const owners = [...preparing];

        if (!owners.length) return context;

        for (const owner of owners) {
            owner.pending++;

            owner.revision++;
        }

        let finished = false;

        this.#requests.set(context.init, () => {
            if (finished) return;
            finished = true;

            for (const owner of owners) {
                owner.pending--;

                owner.revision++;
            }
        });

        return context;
    }

    async post(context: ResponseContext) {
        if (!this.#requests.has(context.init)) return context.response;

        try {
            // 加载反馈：读完副本再放行，逐块丢弃，避免额外拼接整个响应体。
            const reader = context.response.clone().body?.getReader();

            if (reader) {
                try {
                    while (!(await reader.read()).done) {
                        // The generated client consumes the original response.
                    }
                } finally {
                    reader.releaseLock();
                }
            }
        } finally {
            this.#requests.get(context.init)?.();
        }

        return context.response;
    }

    async onError(context: ErrorContext) {
        this.#requests.get(context.init)?.();
    }
}

export const nextPaint = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export function routeElements(root: ParentNode): HTMLElement[] {
    const elements: HTMLElement[] = [];

    function visit(parent: ParentNode) {
        for (const element of parent.querySelectorAll<HTMLElement>("*")) {
            elements.push(element);

            if (element.shadowRoot) visit(element.shadowRoot);
        }
    }

    visit(root);

    return elements;
}

export async function waitForPage(root: HTMLElement, preparation: PagePreparation) {
    const signal = preparation.controller.signal;

    // 字体沿既有1800ms边界；业务请求不以固定延时提前放行。
    const media = routeElements(root).filter(
        (element): element is HTMLImageElement =>
            element instanceof HTMLImageElement && !element.complete,
    );

    let mediaTimeout: ReturnType<typeof setTimeout> | undefined;

    try {
        await Promise.race([
            Promise.all([
                document.fonts.ready,
                ...media.slice(0, 8).map((image) => image.decode().catch(() => {})),
            ]),
            new Promise((resolve) => {
                mediaTimeout = setTimeout(resolve, 1800);
            }),
        ]);
    } finally {
        clearTimeout(mediaTimeout);
    }

    let stable = 0;

    while (!signal.aborted) {
        const revision = preparation.revision;
        const updates: Promise<unknown>[] = [];

        for (const element of routeElements(root)) {
            const update = (element as HTMLElement & { updateComplete?: Promise<unknown> })
                .updateComplete;

            if (update) updates.push(update);
        }

        await Promise.all(updates);

        if (signal.aborted) return;

        // 组件绘制动画：等待两次绘制，让首屏模块在同一准备期内完成连续挂载。
        await nextPaint();
        await nextPaint();

        if (signal.aborted) return;

        const busy = routeElements(root).some((element) => {
            if (
                !element.matches(
                    'ak-spinner, ak-empty-state[loading], ak-empty-state[default-label], [aria-busy="true"]',
                )
            )
                return false;

            // visibility由准备门控继承；display/实际布局用于排除非活动页签。
            return (
                element.getClientRects().length > 0 && getComputedStyle(element).display !== "none"
            );
        });

        stable =
            !preparation.pending && !busy && revision === preparation.revision ? stable + 1 : 0;

        // 连续三次安静检查才算整页完成，避免异步模块在点阵撤下后才露出局部加载。
        if (stable >= 3) return;
    }
}
