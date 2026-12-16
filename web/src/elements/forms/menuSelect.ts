import { followPanel } from "#common/floating-placement";

import { noChange } from "lit";
import { AsyncDirective } from "lit/async-directive.js";
import { directive, type ElementPart } from "lit/directive.js";

// 选择下拉菜单：保留 select 的提交、校验、原生标签与读屏语义，只接管单选弹层。
class MenuSelect extends AsyncDirective {
    private select!: HTMLSelectElement;
    private events?: AbortController;
    private close?: () => void;

    public render() {
        return noChange;
    }

    public override update(part: ElementPart) {
        this.select = part.element as HTMLSelectElement;

        if (!this.events) this.reconnected();

        return noChange;
    }

    protected override disconnected() {
        this.close?.();
        this.events?.abort();
        this.events = undefined;
    }

    protected override reconnected() {
        const select = this.select;

        if (this.events || !HTMLElement.prototype.showPopover || select.multiple || select.size > 1)
            return;

        this.events = new AbortController();
        const { signal } = this.events;

        select.addEventListener(
            "mousedown",
            (event) => {
                if (event.button === 0) event.preventDefault();
            },
            { signal },
        );

        select.addEventListener(
            "click",
            (event) => {
                event.preventDefault();

                if (this.close) this.close();
                else this.open();
            },
            { signal },
        );

        select.addEventListener(
            "keydown",
            (event) => {
                if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(event.key))
                    return;

                event.preventDefault();
                event.stopPropagation();
                this.open(event.key);
            },
            { signal },
        );
    }

    private open(key?: string) {
        const select = this.select;

        if (select.matches(":disabled") || this.close) return;
        const options = Array.from(select.options).filter((item) => !item.hidden);

        if (!options.some((item) => !item.matches(":disabled"))) return;
        const panel = document.createElement("div");
        panel.className = "pf-c-dropdown__menu ak-first-options";
        panel.popover = "auto";
        panel.role = "listbox";

        panel.ariaLabel =
            select.ariaLabel || select.labels?.[0]?.textContent?.trim() || select.name;

        const close = (restore = false) => {
            this.close = undefined;
            stop();
            panel.remove();
            select.removeAttribute("aria-expanded");

            if (restore) select.focus({ preventScroll: true });
        };

        const enabled: HTMLButtonElement[] = [];

        for (const option of options) {
            const item = document.createElement("button");
            item.type = "button";
            item.role = "option";
            item.dataset.testid = "select-option-" + option.index;
            item.className = "pf-c-dropdown__menu-item";
            item.disabled = option.matches(":disabled");
            item.ariaSelected = String(option.selected);
            item.textContent = option.label;
            item.tabIndex = -1;

            if (!item.disabled) enabled.push(item);

            item.onclick = () => {
                close(true);

                if (
                    !select.contains(option) ||
                    option.selected ||
                    option.matches(":disabled") ||
                    select.matches(":disabled")
                )
                    return;

                select.selectedIndex = option.index;
                select.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
                select.dispatchEvent(new Event("change", { bubbles: true }));
            };

            panel.append(item);
        }

        const move = (index: number) => {
            const item = enabled[(index + enabled.length) % enabled.length];
            item.focus({ preventScroll: true });
            item.scrollIntoView({ block: "nearest" });
        };

        panel.onkeydown = (event) => {
            const i = enabled.indexOf(event.target as HTMLButtonElement);

            switch (event.key) {
                case "Escape":
                    close(true);
                    break;
                case "Home":
                    move(0);
                    break;
                case "End":
                    move(-1);
                    break;
                case "ArrowDown":
                    move(i + 1);
                    break;
                case "ArrowUp":
                    move(i - 1);
                    break;
                case "Tab":
                    close(true);
                    return;
                default:
                    return;
            }

            event.stopPropagation();
            event.preventDefault();
        };

        panel.addEventListener("toggle", () => {
            if (panel.isConnected && !panel.matches(":popover-open")) close();
        });

        select.focus({ preventScroll: true });
        select.after(panel);
        panel.showPopover();
        select.ariaExpanded = "true";
        const stop = followPanel(select, panel, () => close());

        this.close = close;
        const active = enabled.findIndex((item) => item.ariaSelected === "true");
        move(key === "Home" ? 0 : key === "End" ? -1 : Math.max(0, active));
    }
}

export const menuSelect = directive(MenuSelect);
