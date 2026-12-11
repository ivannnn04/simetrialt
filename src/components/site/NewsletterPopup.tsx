"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";
import { subscribeNewsletter } from "@/actions/newsletter";
import { DotButton } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { CloseIcon } from "@/components/ui/Icons";
import { useContacts, useT } from "@/i18n/client";

export const OPEN_NEWSLETTER_EVENT = "simetria:open-newsletter";
const SEEN_KEY = "simetria-newsletter-seen";
const AUTO_DELAY_MS = 30_000;
const SNOOZE_MS = 30 * 24 * 3600 * 1000; // after closing or signing up the pop-up stays away for 30 days

const remember = () => {
  try {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch {
    /* private mode: it may come back on the next visit, which is acceptable */
  }
};

/** Newsletter pop-up: opened from the footer "Newsletter" link, and once, 30 s into a visit, unless it was seen in the last 30 days. */
export function NewsletterPopup() {
  const t = useT().newsletter;
  const contacts = useContacts();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(subscribeNewsletter, undefined);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_NEWSLETTER_EVENT, onOpen);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let recent = false;
    try {
      recent = Date.now() - Number(localStorage.getItem(SEEN_KEY) ?? 0) < SNOOZE_MS;
    } catch {
      recent = false;
    }
    if (!recent) timer = setTimeout(() => setOpen(true), AUTO_DELAY_MS);
    return () => {
      window.removeEventListener(OPEN_NEWSLETTER_EVENT, onOpen);
      if (timer) clearTimeout(timer);
    };
  }, []);

  const close = () => {
    setOpen(false);
    remember();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (state?.ok) remember();
  }, [state]);

  if (!open) return null;
  const privacy = contacts.privacyUrl && contacts.privacyUrl !== "#" ? contacts.privacyUrl : null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={t.title}>
      <button type="button" aria-label={t.close} onClick={close} className="absolute inset-0 cursor-default bg-black/40" tabIndex={-1} />
      {/* Figma "Newsletter pop-up" (4570:65493): photo 360px on the left, copy and form on the right */}
      <div className="relative flex max-h-full w-full max-w-[880px] overflow-y-auto bg-cream shadow-[0_24px_64px_rgba(0,0,0,0.18)] md:min-h-[520px]">
        <div className="relative hidden w-[360px] shrink-0 md:block">
          <Image src="/images/newsletter.webp" alt="" fill sizes="360px" className="object-cover" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-10 p-6 pt-14 md:p-12">
          <div className="flex flex-col gap-4">
            <h2 className="text-[32px] font-medium leading-none tracking-[-0.04em] text-[#111] md:text-[46px]">{t.title}</h2>
            <p className="text-[15px] leading-[1.4] tracking-[-0.04em] text-secondary">{t.text}</p>
          </div>
          {state?.ok ? (
            <div className="flex flex-col gap-6">
              <p role="status" className="text-[18px] leading-[1.3] tracking-[-0.04em] text-ink">{t.thanks}</p>
              <DotButton type="button" className="w-full" onClick={() => setOpen(false)}>{t.close}</DotButton>
            </div>
          ) : (
            <form action={action} className="flex flex-col gap-4">
              <div className="flex flex-col gap-8">
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
                <Field name="email" type="email" label={t.email} required autoComplete="email" />
                <DotButton type="submit" className="w-full" disabled={pending}>
                  {pending ? t.sending : t.subscribe}
                </DotButton>
              </div>
              {state?.error && <p role="alert" className="text-[14px] leading-none tracking-[-0.04em] text-[#fb3b30]">{state.error}</p>}
              <p className="text-[12px] leading-[1.4] tracking-[-0.02em] text-secondary">
                {t.consentBefore}
                {privacy ? (
                  <a href={privacy} className="underline transition-colors hover:text-ink">{t.consentLink}</a>
                ) : (
                  t.consentLink
                )}
                {t.consentAfter}
              </p>
            </form>
          )}
        </div>
        <button ref={closeRef} type="button" aria-label={t.close} onClick={close} className="absolute right-5 top-5 text-black transition-colors hover:text-accent">
          <CloseIcon className="size-6" />
        </button>
      </div>
    </div>
  );
}

/** A footer link that opens the pop-up. */
export function NewsletterLink({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-haspopup="dialog" aria-label={label} onClick={() => window.dispatchEvent(new Event(OPEN_NEWSLETTER_EVENT))} className={className}>
      {children}
    </button>
  );
}
