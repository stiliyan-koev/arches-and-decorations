"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Filters from "@/components/catalog/Filters";
import FilterSheet from "@/components/catalog/FilterSheet";
import ProductCard from "@/components/catalog/ProductCard";
import OfferButton from "@/components/catalog/OfferButton";
import FloatingOfferButton from "@/components/catalog/FloatingOfferButton";
import ModeSwitch from "@/components/catalog/ModeSwitch";
import MiniBasket from "@/components/basket/MiniBasket";
import { ChevronDownIcon } from "@/components/home/Icons";
import {
  activeFilterCount,
  BANDS,
  catalogHref,
  EMPTY_STATE,
  hasActiveFilters,
  SORTS,
  visibleProducts,
  type FilterState,
  type Mode,
  type PlpData,
  type SortKey,
} from "@/lib/catalog-plp";

// How many cards to render before "Покажи още". Generous so today's small
// catalog shows in full; a larger catalog gets a show-more instead of pagination.
const PAGE = 24;

// The page's own noun phrase, deliberately not the homepage's „Украса с балони
// и арки във Варна“ — the two shouldn't compete for the same words. Matches the
// <title> in app/(site)/catalog/page.tsx.
const CATALOG_HEADING = "Каталог — балони, арки и калъфи за украса във Варна";

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export default function CatalogView({
  data,
  initialState,
  labourPrice,
}: {
  data: PlpData;
  initialState: FilterState;
  labourPrice: number; // „Труд за украса“, from the settings table
}) {
  const [state, setState] = useState<FilterState>(initialState);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  // The mini-basket drawer. `lastAdded` is the line key of the product (and
  // colour) whose „Добави“ opened it (null when opened from the pill);
  // `basketFull` is set when an add was refused; `openedFrom` gets focus back
  // on close.
  const [basketOpen, setBasketOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [basketFull, setBasketFull] = useState(false);
  const openedFrom = useRef<HTMLElement | null>(null);
  // Whether the „Вашата оферта“ pill is on screen. When it isn't, the floating
  // basket button takes its place.
  const pillRef = useRef<HTMLDivElement>(null);
  const [pillInView, setPillInView] = useState(true);

  // Keep the URL in step with the view so it survives a reload and can be shared.
  // replaceState, not push — Back should leave the catalog, not undo nine filter
  // clicks. One category picked = its own page, /catalog/arches, the address
  // search engines index; anything else is /catalog with a query string. Only
  // writes when the URL would actually change, so it's a no-op on a matching
  // reload and doesn't depend on effect-timing quirks.
  useEffect(() => {
    const target = catalogHref(state);
    const current = `${window.location.pathname}${window.location.search}`;
    if (target !== current) {
      window.history.replaceState(null, "", target);
    }
  }, [state]);

  // The top margin is the sticky site header (two rows on phones): a pill
  // tucked under it counts as out of view.
  useEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;
    const observer = new IntersectionObserver(
      ([entry]) => setPillInView(entry.isIntersecting),
      { rootMargin: "-110px 0px 0px 0px" },
    );
    observer.observe(pill);
    return () => observer.disconnect();
  }, []);

  // One category picked: the page is about it, so the heading says so.
  const onlyCategory =
    state.cats.length === 1
      ? data.categories.find((c) => c.slug === state.cats[0])
      : undefined;

  const visible = visibleProducts(data.products, state);
  const shown = visible.slice(0, limit);
  // Nothing under „Украса с монтаж от нас“, but the same choice has products under
  // „Под наем“: they are rent-only, and the empty state says so.
  const onlyForRent =
    visible.length === 0 &&
    state.mode === "service" &&
    visibleProducts(data.products, { ...state, mode: "rent" }).length > 0;
  const activeCount = activeFilterCount(state);
  const filtersActive = hasActiveFilters(state);

  // --- state updates ---
  const setMode = (mode: Mode) => setState((s) => ({ ...s, mode }));
  const setSort = (sort: SortKey) => setState((s) => ({ ...s, sort }));
  const toggleCat = (slug: string) =>
    setState((s) => ({ ...s, cats: toggle(s.cats, slug) }));
  const toggleColor = (slug: string) =>
    setState((s) => ({ ...s, colors: toggle(s.colors, slug) }));
  const toggleBand = (id: string) =>
    setState((s) => ({ ...s, bands: toggle(s.bands, id) }));
  // Reset the facets but keep the chosen sort (matches the reference) and the
  // mode, which isn't a filter: it has its own switch at the top.
  const clearFilters = () =>
    setState((s) => ({ ...EMPTY_STATE, mode: s.mode, sort: s.sort }));

  function openBasket(addedKey: string | null, full = false) {
    openedFrom.current = document.activeElement as HTMLElement | null;
    setLastAdded(addedKey);
    setBasketFull(full);
    setBasketOpen(true);
  }

  // Stable, because the drawer's Escape listener depends on it.
  const closeBasket = useCallback(() => {
    setBasketOpen(false);
    openedFrom.current?.focus();
  }, []);

  const closeSheet = () => {
    setSheetOpen(false);
    filterButtonRef.current?.focus();
  };

  // Active-filter chips, each removable.
  const chips: { key: string; label: string; onRemove: () => void }[] = [];
  for (const slug of state.cats) {
    const name = data.categories.find((c) => c.slug === slug)?.name ?? slug;
    chips.push({ key: `cat-${slug}`, label: name, onRemove: () => toggleCat(slug) });
  }
  for (const slug of state.colors) {
    const name = data.colors.find((c) => c.slug === slug)?.name ?? slug;
    chips.push({
      key: `color-${slug}`,
      label: name,
      onRemove: () => toggleColor(slug),
    });
  }
  for (const id of state.bands) {
    const label = BANDS.find((b) => b.id === id)?.label ?? id;
    chips.push({ key: `band-${id}`, label, onRemove: () => toggleBand(id) });
  }

  const countWord = visible.length === 1 ? "продукт" : "продукта";

  // The browser's own arrow ignores the padding and hugs the rounded edge, so
  // it is hidden (appearance-none) and our chevron sits 1rem in, like the text.
  const sortSelect = (
    <span className="relative inline-flex">
      <select
        aria-label="Подреди по"
        value={state.sort}
        onChange={(e) => setSort(e.target.value as SortKey)}
        className="min-h-[44px] appearance-none rounded-full border border-border-strong bg-surface pr-10 pl-4 text-sm font-semibold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
      >
        {SORTS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2">
        <ChevronDownIcon size={16} />
      </span>
    </span>
  );

  // Nothing in the catalog at all: no database yet, or the read failed (and a
  // category page can't tell that from an unknown slug). Filters have nothing
  // to filter and the basket nothing to price, so the page says „Очаквайте
  // скоро“, the way /gallery does without photos.
  if (data.products.length === 0) {
    return (
      <div className="mx-auto max-w-[1140px] px-5 pt-14 pb-16">
        <h1 className="text-[clamp(2rem,4vw,2.6rem)] font-bold">{CATALOG_HEADING}</h1>
        <div className="mt-8 flex flex-col items-center gap-3.5 rounded-card border border-dashed border-border bg-surface px-10 py-16 text-center">
          <h2 className="text-xl font-semibold">Очаквайте скоро</h2>
          <p className="max-w-[420px] text-sm text-muted">
            Подреждаме каталога със снимки и цени. Пишете ни и ще ви кажем какво
            можем за вашия празник.
          </p>
          <Link
            href="/about"
            className="inline-flex min-h-[44px] items-center rounded-full bg-cta px-6 text-sm font-extrabold text-white hover:bg-cta-strong focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
          >
            Свържете се с нас
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1140px] px-5 pt-6 pb-16">
      <p className="mb-5 flex items-center gap-2.5 rounded-item border border-border bg-surface-2 px-4 py-3 text-[0.82rem] text-muted">
        <span className="h-2 w-2 shrink-0 rounded-full bg-balloon-orange" />
        Предварителен преглед · Цените са примерни. Крайната оферта уточняваме
        лично.
      </p>

      {/* Head */}
      <div className="mb-6 flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="flex flex-1 flex-col gap-2">
          <nav className="text-[0.8rem] text-muted">
            <Link href="/" className="hover:text-cta">
              Начало
            </Link>{" "}
            ·{" "}
            {onlyCategory ? (
              <>
                <Link href="/catalog" className="hover:text-cta">
                  Каталог
                </Link>{" "}
                · {onlyCategory.name}
              </>
            ) : (
              "Каталог"
            )}
          </nav>
          {/* A category's own <title> phrase („Арки във Варна“), or the
              catalog's own (CATALOG_HEADING above). */}
          <h1 className="text-[clamp(2rem,4vw,2.6rem)] font-bold">
            {onlyCategory ? `${onlyCategory.name} във Варна` : CATALOG_HEADING}
          </h1>
          {/* A category with its own text shows it; otherwise the general line. */}
          <p className="max-w-[640px] text-[0.95rem] text-muted">
            {onlyCategory?.description ||
              "Всичко, което може да влезе в украсата ви. Изберете каквото ви харесва и го добавете към офертата — цената остава ориентировъчна до личната среща."}
          </p>
        </div>
        <div ref={pillRef}>
          <OfferButton
            onClick={() => openBasket(null)}
            products={data.products}
          />
        </div>
      </div>

      {data.rentEnabled && <ModeSwitch mode={state.mode} onMode={setMode} />}

      {/* Mobile category pill row, sticky under the site header. top-[69px] is
          the header's height on phones (py-3 + the 44px burger + 1px border),
          so the row stops right below it instead of sliding under it. The
          pills scroll to the screen edge (-mx-5 px-5) with no scrollbar. */}
      <div className="sticky top-[69px] z-30 -mx-5 mb-5 border-b border-border bg-bg/95 py-3 backdrop-blur lg:hidden">
        <div className="no-scrollbar flex scroll-px-5 gap-2.5 overflow-x-auto px-5">
          <PillButton
            href={catalogHref({ ...state, cats: [] })}
            active={state.cats.length === 0}
            onClick={() => setState((s) => ({ ...s, cats: [] }))}
          >
            Всички
          </PillButton>
          {data.categories.map((category) => (
            <PillButton
              key={category.slug}
              href={catalogHref({ ...state, cats: [category.slug] })}
              active={
                state.cats.length === 1 && state.cats[0] === category.slug
              }
              onClick={() => setState((s) => ({ ...s, cats: [category.slug] }))}
            >
              {category.name}
            </PillButton>
          ))}
        </div>
      </div>

      <div className="lg:flex lg:items-start lg:gap-8">
        {/* Desktop sidebar */}
        <aside className="hidden w-[272px] shrink-0 self-start rounded-card border border-border bg-surface p-[22px] lg:sticky lg:top-6 lg:block">
          <div className="mb-4 flex items-center">
            <h2 className="flex-1 text-base font-semibold">Филтри</h2>
            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[0.82rem] font-extrabold text-cta hover:text-cta-strong focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
              >
                Изчисти
              </button>
            )}
          </div>
          <Filters
            data={data}
            state={state}
            onToggleCat={toggleCat}
            onToggleColor={toggleColor}
            onToggleBand={toggleBand}
          />
        </aside>

        {/* Results */}
        <div className="min-w-0 flex-1">
          {/* Desktop toolbar */}
          <div className="mb-4 hidden items-center gap-4 border-b border-border pb-4 lg:flex">
            <div className="text-sm text-muted">
              <strong className="text-base text-ink tabular-nums">
                {visible.length}
              </strong>{" "}
              {countWord}
            </div>
            <div className="flex-1" />
            <span className="text-sm text-muted">Подреди по</span>
            {sortSelect}
          </div>

          {/* Mobile toolbar */}
          <div className="mb-4 flex items-center gap-2.5 lg:hidden">
            <button
              ref={filterButtonRef}
              type="button"
              onClick={() => setSheetOpen(true)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-balloon-pink bg-surface text-sm font-extrabold text-cta focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
            >
              Филтри
              {activeCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-cta px-1.5 text-xs text-white tabular-nums">
                  {activeCount}
                </span>
              )}
            </button>
            <div className="flex-1">{sortSelect}</div>
          </div>

          {/* Active-filter chips */}
          {chips.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2 text-[0.8rem] text-muted">
              <span>Активни:</span>
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-2 rounded-full border border-balloon-pink bg-surface px-3 py-1.5 text-[0.8rem] font-extrabold text-cta-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
                >
                  {chip.label}
                  <span aria-hidden>×</span>
                  <span className="sr-only">— премахни филтъра</span>
                </button>
              ))}
            </div>
          )}

          {visible.length > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-6">
                {shown.map((product, index) => (
                  <ProductCard
                    key={product.slug}
                    product={product}
                    priority={index < 3}
                    filterColors={state.colors}
                    onAdd={openBasket}
                  />
                ))}
              </div>

              {visible.length > limit && (
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setLimit((l) => l + PAGE)}
                    className="min-h-[48px] rounded-full border border-balloon-pink bg-surface px-8 text-sm font-extrabold text-cta hover:bg-surface-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
                  >
                    Покажи още {visible.length - limit}
                  </button>
                </div>
              )}

              <p className="pt-6 text-[0.8rem] text-muted">
                Показани {shown.length} от {data.products.length} продукта ·
                цените са ориентировъчни, монтажът и транспортът се смятат по
                място и дата.
              </p>
            </>
          ) : onlyForRent ? (
            <div className="flex flex-col items-center gap-3.5 rounded-card border border-dashed border-border bg-surface px-10 py-16 text-center">
              <h3 className="text-xl font-semibold">Тези продукти са само под наем</h3>
              <p className="max-w-[420px] text-sm text-muted">
                Не ги монтираме — взимате ги и ги връщате сами. Превключете на
                „Под наем“, за да ги видите.
              </p>
              <button
                type="button"
                onClick={() => setMode("rent")}
                className="min-h-[44px] rounded-full bg-cta px-6 text-sm font-extrabold text-white hover:bg-cta-strong focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
              >
                Покажи под наем
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3.5 rounded-card border border-dashed border-border bg-surface px-10 py-16 text-center">
              <h3 className="text-xl font-semibold">
                Нищо не съвпада с този избор
              </h3>
              <p className="max-w-[420px] text-sm text-muted">
                Махнете някой филтър или ни пишете — част от нещата ги правим по
                поръчка и не са в каталога.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1.5">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-[44px] rounded-full bg-cta px-6 text-sm font-extrabold text-white hover:bg-cta-strong focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
                >
                  Изчисти филтрите
                </button>
                <Link
                  href="/about"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-balloon-pink bg-surface px-6 text-sm font-extrabold text-cta hover:bg-surface-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta"
                >
                  Питайте за поръчка
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      <FloatingOfferButton
        onClick={() => openBasket(null)}
        products={data.products}
        pillInView={pillInView}
      />

      <MiniBasket
        open={basketOpen}
        onClose={closeBasket}
        products={data.products}
        lastAdded={lastAdded}
        full={basketFull}
        mode={state.mode}
        labourPrice={labourPrice}
      />

      <FilterSheet
        open={sheetOpen}
        onClose={closeSheet}
        data={data}
        state={state}
        resultCount={visible.length}
        onToggleCat={toggleCat}
        onToggleColor={toggleColor}
        onToggleBand={toggleBand}
        onClear={clearFilters}
      />
    </div>
  );
}

// A real link, so search engines find every category page from here; a
// plain click filters in place instead of loading the page again.
function PillButton({
  href,
  active,
  onClick,
  children,
}: {
  href: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={(event) => {
        // Ctrl/Cmd/Shift/Alt-click keeps the browser's own behaviour (new tab,
        // window, download).
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
          return;
        }
        event.preventDefault();
        onClick();
      }}
      className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-4 text-[0.85rem] font-bold whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cta ${
        active
          ? "border-cta bg-cta text-white"
          : "border-border bg-surface text-ink"
      }`}
    >
      {children}
    </a>
  );
}
