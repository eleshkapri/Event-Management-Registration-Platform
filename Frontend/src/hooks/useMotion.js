import { useEffect, useRef, useState } from "react";

/**
 * Reveal-once IntersectionObserver so scrolled sections stay settled without
 * re-hiding or trailing behind rapid upward/downward scrolling.
 */
export function useScrollReveal(depsKey = "") {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!elements.length) return undefined;

    if (typeof IntersectionObserver === "undefined") {
      elements.forEach((el) => el.classList.add("is-revealed"));
      return undefined;
    }

    const revealElement = (el) => {
      el.classList.add("is-revealed");
      el.classList.remove("is-above", "is-below");
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            revealElement(entry.target);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.02, rootMargin: "80px 0px -10px 0px" }
    );

    const viewHeight = window.innerHeight;
    const initialRects = elements.map((el) => el.getBoundingClientRect());
    elements.forEach((el, idx) => {
      const rect = initialRects[idx];
      if (rect.top < viewHeight * 1.05 && rect.bottom > 0) {
        revealElement(el);
      } else {
        el.classList.remove("is-revealed", "is-above");
        el.classList.add("is-below");
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [depsKey]);
}

/**
 * Lightweight rAF scroll progress bar driver without scroll-coupled image transforms.
 */
export function useScrollProgress(containerRef) {
  useEffect(() => {
    const target = containerRef?.current || window;
    let rafId = 0;
    let cachedMaxScroll = 1;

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

      const railFill = scope.querySelector(".lp-scroll-rail__fill");
      if (railFill) {
        railFill.style.transform = `scaleX(${progress.toFixed(4)})`;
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
