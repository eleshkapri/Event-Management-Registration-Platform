import { useEffect, useRef, useState } from "react";

/**
 * On-screen bidirectional scroll-reveal observer:
 * Triggers individual card glides just inside the visible viewport (-18px)
 * so every card animates visibly both when scrolling down and when scrolling up.
 */
export function useScrollReveal(depsKey = "") {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!elements.length) return undefined;

    if (typeof IntersectionObserver === "undefined") {
      elements.forEach((el) => {
        el.dataset.revealState = "revealed";
      });
      return undefined;
    }

    const syncFromTop = (el, isVisible, top) => {
      if (isVisible) {
        if (el.dataset.revealState !== "revealed") {
          el.dataset.revealState = "revealed";
        }
        return;
      }
      el.dataset.revealState = top < 0 ? "above" : "below";
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          syncFromTop(entry.target, entry.isIntersecting, entry.boundingClientRect.top);
        }
      },
      { threshold: 0.04, rootMargin: "-18px 0px -18px 0px" }
    );

    const viewHeight = window.innerHeight;
    const initialRects = elements.map((el) => el.getBoundingClientRect());
    elements.forEach((el, idx) => {
      const rect = initialRects[idx];
      const inView = rect.top < viewHeight - 16 && rect.bottom > 16;
      syncFromTop(el, inView, rect.top);
      observer.observe(el);
    });

    return () => observer.disconnect();
  }, [depsKey]);
}

/**
 * Lightweight rAF scroll progress driver updating ONLY cached compositor targets
 * (.lp-scroll-rail__fill scaleX and scoped .lp-hero Y-translation parallax).
 */
export function useScrollProgress(containerRef) {
  useEffect(() => {
    const target = containerRef?.current || window;
    let rafId = 0;
    let cachedMaxScroll = 1;
    let lastHeroP = -1;
    let cachedRailEl = null;
    let cachedHeroEl = null;

    const cacheDomTargets = () => {
      const scope = containerRef?.current || document;
      cachedRailEl = scope.querySelector(".lp-scroll-rail__fill");
      cachedHeroEl = scope.querySelector(".lp-hero");
    };

    const measureScrollBounds = () => {
      const el = containerRef?.current;
      cachedMaxScroll = el
        ? Math.max(1, el.scrollHeight - el.clientHeight)
        : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      cacheDomTargets();
    };

    const update = () => {
      rafId = 0;
      const el = containerRef?.current;
      const y = el ? el.scrollTop : window.scrollY;
      const progress = Math.min(1, Math.max(0, y / cachedMaxScroll));
      const heroProgress = Number(Math.min(1, Math.max(0, y / 600)).toFixed(3));

      if (!cachedRailEl || !cachedRailEl.isConnected || !cachedHeroEl || !cachedHeroEl.isConnected) {
        cacheDomTargets();
      }

      if (cachedRailEl) {
        cachedRailEl.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      if (heroProgress !== lastHeroP) {
        lastHeroP = heroProgress;
        if (cachedHeroEl) {
          cachedHeroEl.style.setProperty("--hero-p", String(heroProgress));
        }
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    const onResize = () => {
      measureScrollBounds();
      onScroll();
    };

    measureScrollBounds();
    update();

    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(containerRef?.current || document.documentElement);
    }

    return () => {
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      if (resizeObserver) resizeObserver.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [containerRef]);
}

/**
 * Smoothly counts up numeric values while tracking mid-flight value so updates never snap to 0.
 */
export function useCountUp(target, duration = 680) {
  const endVal = Number(target) || 0;
  const [value, setValue] = useState(endVal);
  const currentRef = useRef(endVal);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === endVal) return undefined;

    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
    ) {
      currentRef.current = endVal;
      const id = requestAnimationFrame(() => setValue(endVal));
      return () => cancelAnimationFrame(id);
    }

    const startTime = performance.now();
    let frameId = 0;

    const step = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + (endVal - startVal) * eased);
      currentRef.current = nextVal;
      setValue(nextVal);
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        currentRef.current = endVal;
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [endVal, duration]);

  return value;
}

/**
 * Shared accessibility helper for modals/dialogs: closes on Escape, traps Tab focus,
 * and restores focus to the triggering element on close.
 */
export function useModalAccessibility(isOpen, onClose, dialogRef) {
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const rafId = requestAnimationFrame(() => {
      const container = dialogRef?.current;
      if (!container) return;
      const focusable = container.querySelector(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable instanceof HTMLElement) {
        focusable.focus();
      } else {
        container.focus();
      }
    });

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose?.();
        return;
      }
      if (e.key === "Tab" && dialogRef?.current) {
        const items = Array.from(
          dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, onClose, dialogRef]);
}
