import { useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";
export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let activePageTransition: ViewTransition | undefined;
export function animatePageChange(
  update: () => void,
  direction: "forward" | "back",
) {
  activePageTransition?.skipTransition();
  if (prefersReducedMotion()) {
    update();
    return;
  }
  document.documentElement.dataset.navDirection = direction;
  if (typeof document.startViewTransition === "function") {
    activePageTransition = document.startViewTransition(() =>
      flushSync(update),
    );
    // Snapshot animations are progressive enhancement; navigation still completes if skipped.
    void activePageTransition.ready.catch(() => {});
    void activePageTransition.finished.catch(() => {});
  } else {
    flushSync(update);
    document.querySelector("main[data-page]")?.animate(
      [
        {
          opacity: 0,
          transform: `translateX(${direction === "back" ? -24 : 24}px)`,
        },
        { opacity: 1, transform: "translateX(0)" },
      ],
      { duration: 180, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  }
}
// Keep native dialogs mounted until the exit animation finishes so focus and
// unsaved-change handling continue to work throughout the transition.
export function useDialogMotion(ref: RefObject<HTMLDialogElement | null>) {
  const closing = useRef(false),
    animation = useRef<Animation | null>(null);
  useEffect(() => () => animation.current?.cancel(), []);
  return (finish: () => void) => {
    if (closing.current) return;
    const node = ref.current;
    if (!node || !node.open || prefersReducedMotion()) {
      finish();
      return;
    }
    closing.current = true;
    const style = getComputedStyle(node);
    const first = { opacity: style.opacity, transform: style.transform };
    node.dataset.closing = "true";
    node.inert = true;
    animation.current = node.animate(
      [first, { opacity: 0, transform: "translateY(6px) scale(.97)" }],
      { duration: 130, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" },
    );
    void animation.current.finished.then(finish).catch(() => {});
  };
}
