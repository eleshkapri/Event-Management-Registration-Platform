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
      elements.forEach((el) => el.classList.add("is-revealed"));
      return undefined;
    }

    const syncFromTop = (el, isVisible, top) => {
      if (isVisible) {
        el.classList.add("is-revealed");
        el.classList.remove("is-above", "is-below");
        return;
      }
      el.classList.remove("is-revealed");
      if (top < 0) {
        el.classList.add("is-above");
        el.classList.remove("is-below");
      } else {
        el.classList.add("is-below");
        el.classList.remove("is-above");
      }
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
 * Lightweight rAF scroll progress driver updating ONLY the compositor scroll rail
 * and scoped .lp-hero Y-translation parallax (zero documentElement invalidation).
 */
export function useScrollProgress(containerRef) {
  useEffect(() => {
    const target = containerRef?.current || window;
    let rafId = 0;
    let cachedMaxScroll = 1;
    let lastHeroP = -1;

    const measureScrollBounds = () => {
      const el = containerRef?.current;
      cachedMaxScroll = el
        ? Math.max(1, el.scrollHeight - el.clientHeight)
        : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };

    const update = () => {
      rafId = 0;
      const el = containerRef?.current;
      const scope = el || document;
      const y = el ? el.scrollTop : window.scrollY;
      const progress = Math.min(1, Math.max(0, y / cachedMaxScroll));
      const heroProgress = Number(Math.min(1, Math.max(0, y / 600)).toFixed(3));

      const railFill = scope.querySelector(".lp-scroll-rail__fill");
      if (railFill) {
        railFill.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      if (heroProgress !== lastHeroP) {
        lastHeroP = heroProgress;
        const heroEl = scope.querySelector(".lp-hero");
        if (heroEl) {
          heroEl.style.setProperty("--hero-p", String(heroProgress));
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
      resizeObserver.observe(containerRef?.current || document.body);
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
 * Smoothly counts up KPI metrics on mount/update.
 */
export function useCountUp(target, duration = 680) {
  const endVal = Number(target) || 0;
  const [value, setValue] = useState(0);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    if (startVal === endVal) return undefined;

    const startTime = performance.now();
    let frameId = 0;

    const step = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(startVal + (endVal - startVal) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        prevRef.current = endVal;
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [endVal, duration]);

  return value;
}
