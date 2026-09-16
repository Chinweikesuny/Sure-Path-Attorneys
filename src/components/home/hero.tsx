"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { HeroSlideData } from "./hero-slides";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { cn } from "@/lib/cn";

/** How long each slide holds before the next begins. */
const DWELL_MS = 7000;
/** Text exit being finished before the incoming text cascades in. */
const TEXT_OUT_MS = 430;
/** Reveal choreography for a slide's text. */
const REVEAL_START = 260;
const REVEAL_STEP = 150;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * Homepage hero — a cinematic, full-viewport slideshow.
 *
 * Editorial background images crossfade slowly behind a layered navy
 * gradient; the typography reveals upward in sequence and is mounted
 * independently from the images so the two never compete. Text image
 * transitions are driven entirely by CSS (no animation framework), the
 * slideshow pauses on hover/focus/interaction, autoplay is disabled under
 * `prefers-reduced-motion`, and content remains readable even without
 * JavaScript.
 */
export function Hero({ slides }: { slides: HeroSlideData[] }) {
  const t = useTranslations("hero");
  const reduced = usePrefersReducedMotion();
  const count = slides.length;

  const [active, setActive] = useState(0);
  const [textIndex, setTextIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  const activeRef = useRef(0);
  const bgRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const regionRef = useRef<HTMLElement>(null);
  const touchX = useRef<number | null>(null);

  const goTo = useCallback((target: number) => {
    const nextIndex = ((target % count) + count) % count;
    if (nextIndex !== activeRef.current) {
      activeRef.current = nextIndex;
      setActive(nextIndex);
      // Image begins its crossfade now; the outgoing text drifts upward and
      // out, then the new text cascades in from below.
      setLeaving(true);
      window.setTimeout(() => {
        setTextIndex(nextIndex);
        setLeaving(false);
      }, TEXT_OUT_MS);
    } else {
      // Re-selecting the current slide still restarts the dwell timer.
      setResetKey((k) => k + 1);
    }
  }, [count]);

  // Autoplay. Any hover, focus, reduced-motion preference or in-flight text
  // transition pauses the schedule; every manual interaction resets it.
  useEffect(() => {
    if (reduced || paused || leaving) return;
    const timeout = window.setTimeout(() => goTo(activeRef.current + 1), DWELL_MS);
    return () => window.clearTimeout(timeout);
  }, [active, reduced, paused, leaving, resetKey, goTo]);

  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);

  // Arrow-key navigation works whenever focus is inside the hero.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const region = regionRef.current;
      if (!region || !(e.target instanceof Node) || !region.contains(e.target)) return;
      if (e.key === "ArrowRight") goTo(activeRef.current + 1);
      else if (e.key === "ArrowLeft") goTo(activeRef.current - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo]);

  // Faint differential parallax: the background drifts very slightly against
  // the overlay as the page scrolls. Disabled on small screens and with
  // reduced motion — depth, never spectacle.
  useEffect(() => {
    if (reduced || !window.matchMedia("(min-width: 1024px)").matches) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const progress = Math.min(window.scrollY / window.innerHeight, 1.2);
        bgRef.current?.style.setProperty("--parallax-y", `${progress * 46}px`);
        overlayRef.current?.style.setProperty("--parallax-y", `${progress * 24}px`);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, [reduced]);

  const prepared = Math.min(active + 2, count);
  const slide = slides[active];
  const textSlide = slides[textIndex];

  return (
    <section
      ref={regionRef}
      role="region"
      aria-roledescription="carousel"
      aria-label={t("ariaLabel")}
      aria-live="off"
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const deltaX = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(deltaX) > 48) goTo(activeRef.current + (deltaX < 0 ? 1 : -1));
      }}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) resume();
      }}
      className="relative isolate flex min-h-[92svh] w-full flex-col overflow-hidden bg-navy-950 lg:min-h-[100svh]"
    >
      {/* Background image stack — mounted one slide ahead, crossfading on opacity. */}
      <div aria-hidden="true" className="absolute inset-0">
        {slides.slice(0, prepared).map((imageSlide, i) => (
          <div
            key={imageSlide.id}
            ref={i === active ? bgRef : undefined}
            className={cn("hero-crossfade absolute -inset-[6%]")}
            style={{
              opacity: i === active ? 1 : 0,
              transform: "translate3d(0, var(--parallax-y, 0px), 0) scale(1.045)",
            }}
          >
            <Image
              src={imageSlide.image}
              alt={imageSlide.alt}
              fill
              sizes="100vw"
              priority={i === 0}
              placeholder={typeof imageSlide.image === "string" ? "empty" : "blur"}
              loading={i === 0 ? "eager" : "lazy"}
              className={cn(
                "object-cover",
                imageSlide.position,
                i === 0 && "hero-settle",
              )}
            />
          </div>
        ))}
      </div>

      {/* Layered overlay: base tint, left-to-right and top-to-bottom gradients
          that stay darker behind the type and lighter at the focal point, plus
          a soft edge vignette. Never an even darkening. */}
      <div
        ref={overlayRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          transform: "translate3d(0, calc(var(--parallax-y, 0px) * -0.4), 0) scale(1.02)",
        }}
      >
        <div
          className="absolute inset-0"
          style={{ backgroundColor: "rgba(4, 13, 32, 0.36)" }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(4,13,32,0.92) 0%, rgba(4,13,32,0.44) 42%, rgba(4,13,32,0.1) 72%, rgba(4,13,32,0.03) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(4,13,32,0.5) 0%, rgba(4,13,32,0.1) 32%, rgba(4,13,32,0) 56%, rgba(4,13,32,0.62) 86%, rgba(4,13,32,0.92) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 120% at 75% 42%, rgba(4,13,32,0) 0%, rgba(4,13,32,0) 58%, rgba(4,13,32,0.5) 100%)",
          }}
        />
      </div>

      {/* Typographic composition — stacked statement, dominant against imagery. */}
      <div className="relative z-10 flex min-h-[92svh] flex-col justify-end pt-[6.5rem] pb-[9rem] lg:min-h-[100svh] lg:justify-center lg:pt-[5rem] lg:pb-[8.5rem]">
        <Container className="w-full">
          <div
            key={`${textIndex}-${leaving ? "out" : "in"}`}
            className={cn("max-w-3xl", leaving && "hero-out")}
          >
            <div
              className="hero-reveal"
              style={{ animationDelay: `${REVEAL_START}ms` }}
            >
              <Overline onDark>{textSlide.eyebrow}</Overline>
            </div>

            <h1 className="mt-7 space-y-[0.18em] font-serif text-hero font-[400] leading-[1.04] tracking-[-0.02em] text-paper text-balance">
              {textSlide.lines.map((line, li) => (
                <span
                  key={line}
                  className="hero-reveal block"
                  style={{
                    animationDelay: `${REVEAL_START + REVEAL_STEP * (li + 1)}ms`,
                  }}
                >
                  {line}
                </span>
              ))}
            </h1>

            <p
              className="hero-reveal mt-7 max-w-xl text-lead text-paper/75"
              style={{
                animationDelay: `${REVEAL_START + REVEAL_STEP * (textSlide.lines.length + 1)}ms`,
              }}
            >
              {textSlide.supporting}
            </p>

            <div
              className="hero-reveal mt-10 flex flex-wrap gap-4"
              style={{
                animationDelay: `${REVEAL_START + REVEAL_STEP * (textSlide.lines.length + 2)}ms`,
              }}
            >
              <Button href="/practice-areas" variant="on-dark" size="md">
                {t("explorePractice")}
              </Button>
              <Button href="/contact" variant="outline-dark" size="md">
                {t("speakWithUs")}
              </Button>
            </div>
          </div>
        </Container>
      </div>

      {/* Screen-reader announcement of the current slide. */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {`${slide.eyebrow}. ${slide.lines.join(" ")}`}
      </p>

      {/* Progress indicator: thin gold line, no dots. Understated counter. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
        <Container className="flex items-center justify-between gap-8 pb-6 lg:pb-7">
          <p className="overline pointer-events-auto text-gold-300" aria-hidden="true">
            {String(active + 1).padStart(2, "0")}
            <span className="mx-2 text-paper/40">—</span>
            {String(count).padStart(2, "0")}
          </p>
          <p className="sr-only">{t("slideOf", { current: active + 1, total: count })}</p>

          <div
            role="group"
            aria-label={t("slideProgress")}
            className="pointer-events-auto flex w-full max-w-[12rem] items-center gap-1.5 lg:max-w-[16rem]"
          >
            {slides.map((progressSlide, i) => {
              const isActive = i === active;
              const isPast = i < active;
              return (
                <button
                  key={progressSlide.id}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={t("goToSlide", { n: i + 1, label: progressSlide.eyebrow })}
                  aria-current={isActive ? "step" : undefined}
                  className="group relative h-[3px] flex-1 py-[11px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-300"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 overflow-hidden rounded-[1px] bg-paper/25 transition-colors duration-[var(--duration-fast)] group-hover:bg-paper/50"
                  >
                    {isActive ? (
                      <span
                        key={`fill-${active}`}
                        className="hero-progress-fill absolute inset-0 bg-gold-400"
                      />
                    ) : isPast ? (
                      <span className="absolute inset-0 bg-gold-400/80" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </Container>
      </div>

      {/* Accessible navigation (focusable, otherwise hidden). */}
      <div className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:left-4 focus-within:top-4 focus-within:z-50 focus-within:flex focus-within:gap-2 focus-within:rounded-[var(--radius-blob)] focus-within:bg-paper focus-within:p-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => goTo(activeRef.current - 1)}
        >
          {t("previousSlide")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => goTo(activeRef.current + 1)}
        >
          {t("nextSlide")}
        </Button>
      </div>
    </section>
  );
}