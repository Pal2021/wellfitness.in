import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import AssetImage from './AssetImage';

// The hidden native control retains form validation; the visible control owns interaction.
export default function AccessibleSelect({
  id,
  name,
  value,
  options,
  onChange,
  disabled = false,
  required = false,
  className = "",
  placeholder = "Choose an option",
  optionImages = {},
  ...aria
}) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const listId = `${controlId}-options`;
  const trigger = useRef(null);
  const menu = useRef(null);
  const typeahead = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState(null);
  const choices = options.map(([key, text]) => ({ value: String(key), text }));
  const selected = choices.findIndex(
    (item) => item.value === String(value ?? ""),
  );
  const choose = (index) => {
    if (!choices[index]) return;
    onChange(choices[index].value);
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  const show = () => {
    setActive(Math.max(0, selected));
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop || 0;
      const bottom = top + (viewport?.height || innerHeight);
      const width = Math.min(rect.width, (viewport?.width || innerWidth) - 32);
      const below = bottom - rect.bottom - 12;
      const above = rect.top - top - 12;
      const upward = below < 220 && above > below;
      const height = Math.max(48, Math.min(280, upward ? above : below));
      setPosition({
        position: "fixed",
        left: Math.max(16, Math.min(rect.left, innerWidth - width - 16)),
        width,
        maxHeight: height,
        ...(upward
          ? { bottom: innerHeight - rect.top + 6 }
          : { top: rect.bottom + 6 }),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (
        !trigger.current?.contains(event.target) &&
        !menu.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    if (open)
      menu.current
        ?.querySelector('[data-active="true"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const keyboard = (event) => {
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      if (!open) {
        show();
        return;
      }
      setActive((index) =>
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? choices.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + choices.length) %
              choices.length,
      );
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(active);
      else show();
    } else if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      const now = Date.now();
      const text =
        (now - typeahead.current.at > 700 ? "" : typeahead.current.text) +
        event.key.toLowerCase();
      typeahead.current = { text, at: now };
      const index = choices.findIndex((item) =>
        item.text.toLowerCase().startsWith(text),
      );
      if (index >= 0) {
        setActive(index);
        setOpen(true);
      }
    }
  };

  return (
    <>
      <button
        {...aria}
        id={controlId}
        ref={trigger}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-required={required}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className={`flex h-12 w-full items-center justify-between gap-3 rounded-[10px] border border-line bg-panel px-3 text-left text-base text-ink outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 disabled:opacity-50 ${className}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={keyboard}
      >
        {optionImages[value] && <AssetImage src={optionImages[value]} width={32} height={32} className="h-8 w-8 shrink-0" />}
        <span className="min-w-0 flex-1 truncate">
          {choices[selected]?.text || placeholder}
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      <select
        hidden
        tabIndex={-1}
        aria-hidden="true"
        data-select-control={controlId}
        name={name}
        value={value ?? ""}
        required={required}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
      {open &&
        position &&
        createPortal(
          <div
            ref={menu}
            id={listId}
            role="listbox"
            aria-label={aria["aria-label"] || name || "Options"}
            style={position}
            className="z-[200] overflow-y-auto overscroll-contain rounded-[10px] border border-line bg-panel p-1 text-ink"
          >
            {choices.map((item, index) => (
              <div
                key={item.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === selected}
                data-value={item.value}
                data-active={index === active}
                onPointerMove={() => setActive(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm leading-5 ${index === selected ? "bg-[var(--color-selected)] text-brand" : index === active ? "bg-elevated" : "hover:bg-elevated"}`}
              >
                {optionImages[item.value] && <AssetImage src={optionImages[item.value]} width={40} height={32} className="h-8 w-10 shrink-0" />}
                <span className="min-w-0 flex-1 break-words">{item.text}</span>
                {index === selected && (
                  <Check size={16} aria-hidden="true" className="shrink-0" />
                )}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
