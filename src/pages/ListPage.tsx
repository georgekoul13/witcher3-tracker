import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../components/Icons";

/**
 * The pushed list screen: back, optional tabs, "Search anything", and a card
 * per row. Quests use it without tabs because their order is the guide's and
 * must not be re-sorted; everything else arrives in tabs.
 */

export interface RowToggle {
  label: string;
  on: boolean;
  onToggle: () => void;
}

export interface ListRow {
  id: string;
  title: string;
  chips: string[];
  /** a dim second line: where to find it, when the title alone won't say */
  note?: string;
  done?: boolean;
  /** the one thing to do next, highlighted apart from the rest */
  active?: boolean;
  onOpen?: () => void;
  /** drag right to complete, drag left to undo; omit to make the row unswipeable */
  onSetDone?: (next: boolean) => void;
  /** ticks shown on the row itself, for things with no detail screen */
  toggles?: RowToggle[];
  /** heading this row sits under; a new value starts a new sticky section */
  group?: string;
}

export interface ListTab {
  key: string;
  label: string;
  rows: ListRow[];
  /** a count for this tab alone, shown under the title while it is open */
  subtitle?: string;
}

/** how far you have to drag before it counts */
const THRESHOLD = 88;

/*
 * Chips past the third are dropped rather than wrapped, so every card is the
 * same height and a list of 458 can be scanned at all. The ones that matter
 * are ordered first by whoever builds the row.
 *
 * Three do not always fit: zone names run as long as "NOVIGRAD/OXENFURT", and
 * three of those want 400px inside a 327px card, which truncates all three
 * into unreadable stubs. So the row is also given a rough character budget
 * and drops a chip rather than cutting every one of them.
 *
 * The budget is estimated rather than measured: measuring means a layout pass
 * per row, and there are 458 of them. Manrope at 13px averages about 7px a
 * character, and each chip costs 20px of padding plus a 7px gap, leaving
 * roughly 31 characters across three chips and 35 across two. CSS still
 * ellipsises as a backstop, so a bad estimate squeezes a chip rather than
 * spilling one past the card.
 */
const MAX_CHIPS = 3;
const CHIP_BUDGET: Record<number, number> = { 3: 31, 2: 35 };

function fitChips(chips: string[]) {
  const room = chips.slice(0, MAX_CHIPS);
  for (let n = room.length; n > 1; n--) {
    const text = room.slice(0, n).reduce((sum, c) => sum + c.length, 0);
    if (text <= (CHIP_BUDGET[n] ?? Infinity)) return room.slice(0, n);
  }
  return room.slice(0, 1);
}

/**
 * A row you can drag horizontally to tick it off: right to complete, left to
 * undo one that is already done. Dragging the other way does nothing, so the
 * gesture always means the same thing in each direction.
 *
 * Pointer events rather than touch events, so a mouse works the same as a
 * finger. The axis is locked on the first few pixels of movement — without
 * that, every attempt to scroll the list would nudge rows sideways.
 */
function SwipeRow({ row, index, innerRef }: {
  row: ListRow;
  /** position in the list, so the rows can stagger in rather than all at once */
  index: number;
  innerRef?: (el: HTMLLIElement | null) => void;
}) {
  const [dx, setDx] = useState(0);
  const [sliding, setSliding] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const axis = useRef<"none" | "x" | "y">("none");

  const canSwipe = !!row.onSetDone;
  const allowed = row.done ? -1 : 1;   // done rows undo leftwards, open rows complete rightwards

  const onPointerDown = (e: React.PointerEvent) => {
    if (!canSwipe || e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY };
    axis.current = "none";
    setSliding(false);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const mx = e.clientX - start.current.x;
    const my = e.clientY - start.current.y;

    if (axis.current === "none") {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      // a mostly-vertical first move is a scroll; leave it alone for good
      axis.current = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (axis.current === "x") {
        setSliding(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        start.current = null;
        return;
      }
    }
    // only the meaningful direction moves, and it resists past the threshold
    const raw = allowed > 0 ? Math.max(0, mx) : Math.min(0, mx);
    const over = Math.max(0, Math.abs(raw) - THRESHOLD);
    setDx(Math.sign(raw) * (Math.abs(raw) - over * 0.65));
  };

  const finish = () => {
    if (axis.current === "x" && Math.abs(dx) >= THRESHOLD) row.onSetDone?.(!row.done);
    start.current = null;
    axis.current = "none";
    setSliding(false);
    setDx(0);
  };

  const armed = Math.abs(dx) >= THRESHOLD;

  const state = row.active ? "active" : row.done ? "done" : "";

  return (
    <li className={`rowcard-wrap ${state}`} ref={innerRef}
      /* only the first screenful staggers; past that it would just be a delay
         before anything appears */
      style={index < 10 ? { "--i": index } as React.CSSProperties : undefined}>
      {canSwipe && (
        /* aria-hidden: this is the colour and word revealed *behind* the card
           while you drag it. Read aloud it claimed every row was done. */
        <span aria-hidden="true"
          className={`rowcard-bg ${row.done ? "undo" : ""} ${armed ? "armed" : ""}`}>
          <Icon name={row.done ? "close" : "check"} size={18} />
          {row.done ? "Not done" : "Done"}
        </span>
      )}

      <div
        className={`rowcard ${state} ${sliding ? "sliding" : ""}`}
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        {/* title and state share the top line: the title takes what is left
            and truncates, the chip keeps its width */}
        <span className="rowcard-top">
          {row.onOpen
            ? (
              <button className="rowcard-main"
                onClick={() => { if (axis.current !== "x") row.onOpen?.(); }}>
                <strong>{row.title}</strong>
              </button>
            )
            : <strong className="rowcard-main">{row.title}</strong>}
          {row.active && <i className="chip-state active">Active</i>}
          {row.done && <i className="chip-state done">Done</i>}
        </span>

        {/* the workbook wrote a few of these as one long sentence; the item
            is the title and the directions belong under it */}
        {row.note && <span className="rowcard-note">{row.note}</span>}

        {row.chips.length > 0 && (
          <span className="rowcard-chips">
            {fitChips(row.chips).map((c, i) => <i key={i}>{c}</i>)}
          </span>
        )}

        {row.toggles && row.toggles.length > 0 && (
          <span className="rowcard-toggles">
            {row.toggles.map((t) => (
              <button key={t.label} onClick={t.onToggle}
                className={`rowtick ${t.on ? "on" : ""}`}
                aria-pressed={t.on}>
                <Icon name="check" size={14} />
                {t.label}
              </button>
            ))}
          </span>
        )}
      </div>
    </li>
  );
}

interface Props {
  title: string;
  /** a quiet count beside the title, for a list long enough to get lost in */
  subtitle?: string;
  tabs: ListTab[];
  onBack: () => void;
  /** a short list with nothing to find does not need a search field */
  search?: boolean;
  /** drop finished rows from the list; the page owns the state so it persists */
  hideDone?: { on: boolean; onToggle: () => void };
  /** which tab to land on, when something opened the page at a category */
  initialTab?: string;
}

export default function ListPage({
  title, subtitle, tabs, onBack, search = true, hideDone, initialTab,
}: Props) {
  const [active, setActive] = useState(
    tabs.some((t) => t.key === initialTab) ? initialTab! : tabs[0]?.key ?? "");
  const [q, setQ] = useState("");

  const activeRef = useRef<HTMLLIElement | null>(null);

  const tab = tabs.find((t) => t.key === active);
  const rows = tab?.rows ?? [];
  const hiding = !!hideDone?.on;
  /* the tab's own count wins on a tabbed page; the suffix is added here so
     every page that takes the filter says the same thing about it */
  const sub = (tab?.subtitle ?? subtitle)
    && `${tab?.subtitle ?? subtitle}${hiding ? " · hidden" : ""}`;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (hiding && r.done) return false;
      if (!needle) return true;
      return r.title.toLowerCase().includes(needle)
        || (r.note ?? "").toLowerCase().includes(needle)
        || r.chips.some((c) => c.toLowerCase().includes(needle))
        // the zone moved from a chip to the section head; searching "velen"
        // has to keep working
        || (r.group ?? "").toLowerCase().includes(needle);
    });
  }, [rows, q, hiding]);

  /*
   * Open on the thing to do next rather than at the top of 458 rows. Only
   * while the list is untouched: once they have searched or switched tab they
   * are looking for something else.
   *
   * Also on hiding or unhiding the finished ones: rows vanish from above the
   * scroll, which otherwise slides the view somewhere arbitrary.
   */
  useEffect(() => {
    if (q) return;
    activeRef.current?.scrollIntoView({ block: "center" });
  }, [active, q, hiding]);

  return (
    <div className="page listpage">
      <header className="track-head">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <Icon name="chevron-right" size={22} className="flip" />
        </button>
        {/* the count is a sibling of the heading, not part of it: inside, the
            heading's accessible name came out as "Quests22 of 458 done" */}
        <div className="page-titles">
          <h1 className="page-title">{title}</h1>
          {sub && <p className="page-title-sub">{sub}</p>}
        </div>
        {hideDone && (
          /* an icon alone would be a guess, so the subtitle above says
             "done hidden" whenever this is on */
          <button className={`icon-btn head-filter ${hiding ? "on" : ""}`}
            aria-pressed={hiding} onClick={hideDone.onToggle}
            aria-label={hiding ? "Show finished again" : "Hide what is finished"}>
            <Icon name="filter" size={21} />
          </button>
        )}
      </header>

      {tabs.length > 1 && (
        <div className="tabstrip" role="tablist" aria-label={title}>
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={t.key === active}
              className={`tab ${t.key === active ? "on" : ""}`}
              onClick={() => setActive(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {search && (
        /* the dock is what sticks: the field itself is inset 24px, and a bare
           sticky field would let rows scroll through the gutters beside it */
        <div className="search-dock">
          <label className="searchbox">
            <Icon name="search" size={20} />
            <input value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Search anything" aria-label={`Search ${title}`} />
          </label>
        </div>
      )}

      <ul className="rowcards">
        {shown.map((r, i) => (
          <Fragment key={r.id}>
            {/*
              458 quests run in the guide's order, which crosses and recrosses
              the map: 34 stretches, some of them a single detour quest. A
              divider per stretch would be noise, but a *sticky* one is the
              only thing on the screen that answers "where am I" — the chip on
              a card tells you about that card, not about the scroll.
            */}
            {r.group && r.group !== shown[i - 1]?.group && (
              /* not aria-hidden: with the zone chip gone from the cards this
                 heading is the only thing that names the zone at all */
              <li className="group-head" role="presentation">
                <h2>{r.group}</h2>
              </li>
            )}
            <SwipeRow row={r} index={i}
              innerRef={r.active ? (el) => { activeRef.current = el; } : undefined} />
          </Fragment>
        ))}
        {shown.length === 0 && (
          <li className="rowcards-empty">
            {q
              ? <>Nothing matches “{q}”{hiding && " among what is left"}.</>
              : "Nothing left here — it is all done."}
          </li>
        )}
      </ul>
    </div>
  );
}
