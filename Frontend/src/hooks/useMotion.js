import { useEffect, useRef, useState } from "react";

/**
 * Bidirectional scroll-reveal observer:
 * Elements glide into place both when scrolling DOWN and when scrolling back UP.
 */
export function useScrollReveal(depsKey = "") {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!elements.length) return undefined;

    if (typeof IntersectionObserver === "undefined") {
      elements.forEach((el) => el.classList.add("is-revealed"));
      return undefined;
    }

    const syncVisibility = (el, isVisible) => {
      if (isVisible) {
        el.classList.add("is-revealed");
        el.classList.remove("is-above", "is-below");
        return;
      }
      const rect = el.getBoundingClientRect();
      el.classList.remove("is-revealed");
      if (rect.top < 0) {
        el.classList.add("is-above");
        el.classList.remove("is-below");
      } else {
        el.classList.add("is-below");
        el.classList.remove("is-above");
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          syncVisibility(entry.target, entry.isIntersecting);
        });
      },
      { threshold: 0.05, rootMargin: "40px 0px -24px 0px" }
    );

    elements.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const inView = rect.top < window.innerHeight * 0.96 && rect.bottom > 0;
      syncVisibility(el, inView);
      observer.observe(el);
    });

    return () => observer.disconnect();
  }, [depsKey]);
}

/**
 * Continuous scroll progress driver for bidirectional hero parallax, zoom, and top scroll rail.
 */
export function useScrollProgress(containerRef) {
  useEffect(() => {
    const target = containerRef?.current || window;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = containerRef?.current;
      const y = el ? el.scrollTop : window.scrollY;
      const maxScroll = el
        ? Math.max(1, el.scrollHeight - el.clientHeight)
        : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

      const host = el || document.documentElement;
      const clampedY = Math.min(Math.max(y, 0), 900);
      const progress = Math.min(1, Math.max(0, y / maxScroll));
      const heroProgress = Math.min(1, Math.max(0, y / 620));

      host.style.setProperty("--scroll-y", `${clampedY}`);
      host.style.setProperty("--scroll-p", progress.toFixed(4));
      host.style.setProperty("--hero-p", heroProgress.toFixed(4));
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    update();
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      target.removeEventListener("scroll", onScroll);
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
