import { PagePreparation, PagePreparationMiddleware } from "#common/page-preparation";

import { describe, expect, it } from "vitest";

describe("page preparation response tracking", () => {
    it("drains chunks without consuming the original or counting completion twice", async () => {
        const owner = new PagePreparation();
        const middleware = new PagePreparationMiddleware();
        const context = { url: "/test", init: {}, fetch: async () => new Response() };

        try {
            await middleware.pre(context);
            expect(owner.pending).toBe(1);

            const response = new Response(
                new ReadableStream({
                    start(controller) {
                        controller.enqueue(new Uint8Array([65]));
                        controller.enqueue(new Uint8Array([66]));
                        controller.close();
                    },
                }),
            );

            expect(await middleware.post({ ...context, response })).toBe(response);
            expect(await response.text()).toBe("AB");
            await middleware.onError({ ...context, error: new Error("late") });
            expect(owner.pending).toBe(0);
            expect(owner.revision).toBe(2);
        } finally {
            owner.dispose();
        }
    });

    it("settles the preparation on empty and failed streams", async () => {
        const owner = new PagePreparation();
        const middleware = new PagePreparationMiddleware();
        const context = { url: "/test", init: {}, fetch: async () => new Response() };

        try {
            await middleware.pre(context);
            const empty = new Response(null, { status: 204 });
            await middleware.post({ ...context, response: empty });
            expect(owner.pending).toBe(0);
            await middleware.pre(context);

            const response = new Response(
                new ReadableStream({
                    start(controller) {
                        controller.error(new Error("interrupted"));
                    },
                }),
            );

            await expect(middleware.post({ ...context, response })).rejects.toThrow("interrupted");
            expect(owner.pending).toBe(0);
        } finally {
            owner.dispose();
        }
    });
});
