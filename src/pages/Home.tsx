import { useState } from "react";
import Icon, { type IconName } from "../components/Icons";
import type { LastPlace } from "../types";
import type { Totals } from "../progress";
import Menu, { type MenuItem } from "../components/Menu";

/**
 * The landing screen: who you are, where you left off, how far along you are,
 * and one button into the map. Everything here is a glance — the thinking
 * happens on the tracking screen.
 */

export interface MarkerStat {
  key: string;
  label: string;
  icon: IconName;
  done: number;
  total: number;
}

const CORE_ICON: Record<string, IconName> = {
  quests: "nav-quests",
  gear: "quest-scavenger-hunt",
  trophies: "nav-collect",
  gwent: "quest-gwent-race",
};

const CORE_LABEL: Record<string, string> = {
  quests: "Quests",
  gear: "Gear",
  trophies: "Trophies",
  gwent: "Gwent",
};

/** the design's reading order, which is not the order totals computes them in */
const CORE_ORDER = ["quests", "gear", "trophies", "gwent"];

/** zone names are shouted in the spreadsheet; the design is not */
function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|[\s/&-])([a-z])/g, (_, sep, c) => sep + c.toUpperCase());
}

function StatCard({
  label, icon, done, total, onOpen,
}: Omit<MarkerStat, "key"> & { onOpen?: () => void }) {
  /*
   * "22 / 458" reads as "22 slash 458" and the label floats free of it, so
   * the whole tile carries one name instead.
   */
  const name = `${label}: ${done} of ${total}`;
  const inside = (
    <>
      <span className="stat-card-head" aria-hidden="true">
        <Icon name={icon} size={16} />
        {label}
      </span>
      <span className="stat-card-num" aria-hidden="true">
        <strong>{done}</strong>
        <i>/{total}</i>
      </span>
    </>
  );

  return (
    <li className="stat-card">
      {/* the four counted categories each have a list behind them, and the
          number is what you look at first — so the number is the way in. The
          map tallies below have no list, so they stay plain readouts. */}
      {onOpen
        ? <button className="stat-card-hit" onClick={onOpen} aria-label={name}>{inside}</button>
        : <span className="stat-card-hit" role="text" aria-label={name}>{inside}</span>}
    </li>
  );
}

interface Props {
  totals: Totals;
  markerStats: MarkerStat[];
  lastPlace?: LastPlace;
  fallbackPlace: string;
  lastSessionCount: number;
  behind: number;
  onStart: () => void;
  onOpenRecent: () => void;
  onOpenQuests: () => void;
  /** open the list behind one of the four counted categories */
  onOpenCategory: (key: string) => void;
  /** export / import, hung off the avatar */
  menu: MenuItem[];
}

export default function Home({
  totals, markerStats, lastPlace, fallbackPlace, lastSessionCount, behind,
  onStart, onOpenRecent, onOpenQuests, onOpenCategory, menu,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pct = Math.round(totals.pct * 100);
  const core = totals.categories
    .filter((c) => c.core)
    .sort((a, b) => CORE_ORDER.indexOf(a.key) - CORE_ORDER.indexOf(b.key));

  return (
    <div className="page home">
      <div className="home-scroll">
        {/* the greeting and the settings button share a row: stacked, they
            cost 148px of empty space before the first real number */}
        <div className="home-head">
          <div className="home-head-text">
            <p className="home-last">
              <Icon name="location-pin" size={15} />
              LAST VISIT
            </p>
            <h1 className="home-place">
              {lastPlace?.name ?? titleCase(fallbackPlace)}
            </h1>
          </div>
          <div className="avatar-wrap">
            <button className="avatar" aria-haspopup="menu" aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)} aria-label="Backup">
              <Icon name="nav-settings" size={22} />
            </button>
            {menuOpen && <Menu items={menu} onClose={() => setMenuOpen(false)} />}
          </div>
        </div>

        {/* what you got through last time you played, and anything you have
            left behind; both open a list rather than explaining themselves.
            A zero is not news, so the first pill waits until there is one */}
        {(lastSessionCount > 0 || behind > 0) && (
          <div className="warn-row">
            {lastSessionCount > 0 && (
              <button className="warn-pill" onClick={onOpenRecent}>
                <strong>{lastSessionCount}</strong> done last session
              </button>
            )}
            {behind > 0 && (
              <button className="warn-pill danger" onClick={onOpenQuests}>
                <strong>{behind}</strong> behind you
              </button>
            )}
          </div>
        )}

        <h2 className="section-label">INSIGHTS</h2>

        <div className="total-card">
          <div className="total-card-head">
            <span>Total progress</span>
            <strong>{pct}%</strong>
          </div>
          {/* the figure is right above it, so the bar is a picture of
              something already said */}
          <div className="bar" aria-hidden="true">
            {/* a floor wider than the track is tall: at 0% this is still a
                short bar, where a square minimum drew a slider's handle */}
            <i style={{ width: `max(22px, ${totals.pct * 100}%)` }} />
          </div>
        </div>

        {/* These four are the percentage above. */}
        <ul className="stat-grid">
          {core.map((c) => (
            <StatCard
              key={c.key}
              label={CORE_LABEL[c.key] ?? c.label}
              icon={CORE_ICON[c.key] ?? "nav-quests"}
              done={c.done}
              total={c.total}
              onOpen={() => onOpenCategory(c.key)}
            />
          ))}
        </ul>

        {/*
          These are not. They are map tallies, and mixed into the same grid the
          919 treasures read as the biggest job left when they count for
          nothing. Three across, under their own heading, says what they are.
        */}
        <h2 className="section-label section-label-sub">ON THE MAP</h2>
        <ul className="stat-grid stat-grid-sub">
          {markerStats.map((m) => (
            <StatCard key={m.key} label={m.label} icon={m.icon}
              done={m.done} total={m.total} />
          ))}
        </ul>
      </div>

      <button className="start-btn" onClick={onStart}>Start tracking</button>
    </div>
  );
}
