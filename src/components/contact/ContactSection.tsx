"use client";

import { useActionState, useState } from "react";
import { submitContact } from "@/actions/leads";
import { DotButton } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/client";
import type { Dictionary } from "@/i18n/dictionaries";

const TIMES = ["14:00", "15:00", "16:00", "17:00"];

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-6" aria-hidden>
      <rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.25" />
      <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

/** Figma "Schedule a call" booking widget (node 4217:46387). Selection is passed into the contact form. */
function BookingWidget({ onBook }: { onBook: (text: string) => void }) {
  const b = useT().contactPage.booking;
  const MONTHS = b.months;
  const WEEKDAYS = b.weekdays;
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth());
  const [year, setYear] = useState(today.getFullYear());
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [kind, setKind] = useState<"showroom" | "virtual">("showroom");

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const summary = day && time ? `${day} ${MONTHS[month]} ${year}, ${time}` : null;

  return (
    <div className="flex w-full flex-col">
      <div className="flex items-center gap-2 rounded-t-[8px] border-x border-t border-line px-6 py-4">
        <CalendarIcon />
        <p className="text-[16px] font-semibold leading-none tracking-[-0.04em] text-ink">{b.title}</p>
      </div>
      {/* Figma "Meeting type" (4575:67235): two option cards with an icon, a title and a note */}
      <div className="flex flex-col gap-3 border-x border-t border-line px-6 py-4">
        <p className="text-[12px] leading-none tracking-[-0.02em] text-secondary">{b.typeLabel}</p>
        <div className="flex gap-2" role="radiogroup" aria-label={b.typeLabel}>
          {(["showroom", "virtual"] as const).map((k) => {
            const on = kind === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(k)}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-3 rounded-[10px] border px-[14px] py-3 text-left transition-colors duration-300",
                  on ? "border-[#282828] bg-[#282828] text-white" : "border-[#ddd] text-[#282828] hover:border-[#282828]"
                )}
              >
                <span
                  aria-hidden
                  className="size-5 shrink-0 bg-current"
                  style={{
                    maskImage: `url(/images/icons/meeting-${k}.svg)`,
                    WebkitMaskImage: `url(/images/icons/meeting-${k}.svg)`,
                    maskRepeat: "no-repeat",
                    WebkitMaskRepeat: "no-repeat",
                    maskSize: "contain",
                    WebkitMaskSize: "contain",
                  }}
                />
                <span className="flex min-w-0 flex-col gap-[2px]">
                  <span className="truncate text-[14px] font-medium leading-[1.3] tracking-[-0.04em]">{b[k]}</span>
                  <span className={cn("truncate text-[12px] leading-none tracking-[-0.04em]", on ? "text-white/70" : "text-secondary")}>{b[`${k}Note` as "showroomNote" | "virtualNote"]}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col border border-line sm:flex-row">
        <div className="flex flex-col items-center gap-3 border-b border-line px-4 pb-3 pt-4 sm:w-[300px] sm:border-b-0 sm:border-r">
          <div className="flex items-center gap-4 text-[14px] font-semibold leading-none tracking-[-0.04em] text-[#1f1f1f]">
            <select value={month} onChange={(e) => { setMonth(Number(e.target.value)); setDay(null); }} className="bg-transparent">
              {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
            <select value={year} onChange={(e) => { setYear(Number(e.target.value)); setDay(null); }} className="bg-transparent">
              {[today.getFullYear(), today.getFullYear() + 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-7 gap-[2px] text-center text-[12px] leading-none tracking-[-0.04em] text-secondary">
            {WEEKDAYS.map((d) => <span key={d} className="w-9">{d}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-[2px]">
            {cells.map((d, i) => (
              <button
                key={i}
                type="button"
                disabled={d === null}
                onClick={() => setDay(d)}
                className={cn(
                  "size-9 rounded-full text-[13px] leading-[1.3] tracking-[-0.04em]",
                  d === null ? "invisible" : d === day ? "bg-[#0073d9] text-white" : "text-[#1f1f1f] hover:bg-line/60"
                )}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-1 flex-col items-center gap-3 p-6">
          <p className="text-[14px] font-semibold leading-none tracking-[-0.04em] text-ink">{b.times}</p>
          <div className="flex w-full flex-col gap-1">
            {TIMES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTime(t)}
                className={cn(
                  "h-10 w-full rounded-[10px] border text-[18px] font-medium leading-none tracking-[-0.04em]",
                  t === time ? "border-ink bg-ink text-white" : "border-line text-ink hover:border-ink"
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col rounded-b-[8px] border-x border-b border-line px-6 py-4">
        <DotButton
          className="w-full"
          disabled={!summary}
          onClick={() => summary && onBook(`${b.request} (${b[kind]}): ${summary}`)}
        >
          {b.book}
        </DotButton>
      </div>
    </div>
  );
}

type FieldErrors = Partial<Record<"firstName" | "email" | "phone" | "message", string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Client-side checks so errors render in the Figma "error" input state instead of browser bubbles. */
function validate(form: HTMLFormElement, msg: Dictionary["contactPage"]["form"]["errors"]): FieldErrors {
  const data = new FormData(form);
  const get = (k: string) => String(data.get(k) ?? "").trim();
  const errors: FieldErrors = {};
  if (!get("firstName")) errors.firstName = msg.firstName;
  const email = get("email");
  if (email && !EMAIL_RE.test(email)) errors.email = msg.email;
  const phone = get("phone");
  if (!phone) errors.phone = msg.phoneRequired;
  else if (!/^[+\d][\d\s()-]{5,}$/.test(phone)) errors.phone = msg.phone;
  if (!get("message")) errors.message = msg.message;
  return errors;
}

export function ContactSection({ initialMessage = "", productSku = "" }: { initialMessage?: string; productSku?: string }) {
  const [state, formAction, pending] = useActionState(submitContact, undefined);
  const [details, setDetails] = useState(initialMessage);
  const [errors, setErrors] = useState<FieldErrors>({});
  const c = useT().contactPage;
  const f = c.form;

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-16 px-4 pb-10 md:pb-[120px] pt-4 md:px-10 lg:flex-row lg:gap-[180px]">
      <form
        action={formAction}
        id="contact-form"
        noValidate
        onSubmit={(e) => {
          const next = validate(e.currentTarget, f.errors);
          setErrors(next);
          if (Object.keys(next).length > 0) {
            e.preventDefault();
            const first = Object.keys(next)[0];
            e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
          }
        }}
        onInput={(e) => {
          const name = (e.target as HTMLElement).getAttribute("name") as keyof FieldErrors | null;
          if (name && errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
        }}
        className="flex flex-1 flex-col justify-between gap-12"
      >
        <div className="flex flex-col gap-12">
          <p className="text-[18px] leading-[1.3] tracking-[-0.04em] text-secondary">{f.eyebrow}</p>
          {state?.message ? (
            <p className="text-[18px] leading-[1.3] tracking-[-0.04em] text-ink">{state.message}</p>
          ) : (
            <div className="flex flex-col gap-10">
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
              {productSku && <input type="hidden" name="productSku" value={productSku} />}
              <Field name="firstName" label={f.firstName} required autoComplete="name" error={errors.firstName} />
              <Field name="email" type="email" label={f.email} autoComplete="email" error={errors.email} />
              <Field name="phone" type="tel" label={f.phone} required autoComplete="tel" error={errors.phone} />
              <Field
                multiline
                name="message"
                label={f.details}
                required
                error={errors.message}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
              {state?.error && <p className="text-[14px] leading-none tracking-[-0.04em] text-[#fb3b30]">{state.error}</p>}
            </div>
          )}
        </div>
        {!state?.message && (
          <DotButton type="submit" className="w-full" disabled={pending}>
            {pending ? f.sending : f.submit}
          </DotButton>
        )}
      </form>

      <div className="flex flex-col gap-6 lg:w-[452px] lg:shrink-0">
        <p className="text-[18px] leading-[1.3] tracking-[-0.04em] text-secondary">{c.booking.eyebrow}</p>
        <BookingWidget
          onBook={(text) => {
            setDetails((d) => (d ? `${d}\n${text}` : text));
            document.getElementById("contact-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
      </div>
    </div>
  );
}
