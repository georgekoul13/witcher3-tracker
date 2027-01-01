import Icon from "../components/Icons";
import { CATEGORY_ICON, colorFor } from "../components/MapView";

/**
 * What every pin means, and which ones you want to see.
 *
 * These are one screen rather than two because they answer the same question
 * from opposite ends: the list of categories *is* the list of switches, and a
 * filter sheet of its own would repeat every icon and name already here.
 *
 * Hiding is by category, not by region. "I don't care about treasures" is as
 * true of Skellige as of Velen, and a filter you had to set again on each map
 * would be worse than no filter at all.
 */
export default function Legend({
  categories, hidden, hideFound, shown, total, foundHere,
  onToggle, onShowAll, onToggleFound, onBack,
}: {
  /** every category on the map you are looking at, commonest first */
  categories: [string, number][];
  hidden: Set<string>;
  hideFound: boolean;
  /** pins on the map right now, and how many this region has in all */
  shown: number;
  total: number;
  /** how many of this region's pins are already ticked off */
  foundHere: number;
  onToggle: (category: string) => void;
  onShowAll: () => void;
  onToggleFound: () => void;
  onBack: () => void;
}) {
  const anyHidden = hidden.size > 0 || hideFound;

  return (
    <div className="page listpage">
      <header className="track-head">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <Icon name="chevron-right" size={22} className="flip" />
        </button>
        <div className="page-titles">
          <h1 className="page-title">Pins</h1>
          <p className="page-title-sub">
            {shown === total
              ? `${total.toLocaleString()} on this map`
              : `${shown.toLocaleString()} of ${total.toLocaleString()} showing`}
          </p>
        </div>
        {anyHidden && (
          <button className="icon-btn head-filter on" onClick={onShowAll}
            aria-label="Show every pin again">
            <Icon name="filter" size={21} />
          </button>
        )}
      </header>

      <div className="legend-scroll">
        <h2 className="section-label">SHOW ME</h2>
        <ul className="legend-list">
          {/*
            The found filter belongs with the categories because it is one
            more answer to "which pins do I want": the ones I have not reached
            yet. It was built into the map from the start and never switched
            on, so a map at 90% stayed as crowded as one at 0%.
          */}
          <li>
            <button className={`legend-row ${hideFound ? "off" : ""}`}
              aria-pressed={!hideFound} onClick={onToggleFound}>
              <span className="legend-icon"><Icon name="check" size={18} /></span>
              <strong>Ones you have found</strong>
              <i>{foundHere}</i>
            </button>
          </li>
        </ul>

        <h2 className="section-label section-label-sub">WHAT THE PINS MEAN</h2>
        <ul className="legend-list">
          {categories.map(([cat, n]) => {
            const off = hidden.has(cat);
            return (
              <li key={cat}>
                <button className={`legend-row ${off ? "off" : ""}`}
                  aria-pressed={!off} onClick={() => onToggle(cat)}>
                  <span className="legend-icon"
                    style={off ? undefined : { color: colorFor(cat) }}>
                    <Icon name={CATEGORY_ICON[cat] ?? "point-of-interest"} size={18} />
                  </span>
                  <strong>{cat}</strong>
                  <i>{n.toLocaleString()}</i>
                </button>
              </li>
            );
          })}
        </ul>

        {/* said once, here, instead of on every quest that has no pin */}
        <p className="legend-note">
          A quest whose name matches one of these markers is linked to it for
          you, and gets a <strong>Show on map</strong> button. Hunts mostly are
          not: their pins are named for the diagram or the loot rather than the
          quest. Open one and choose <strong>Set location</strong> to point at
          the spot yourself — a link you make by hand always wins.
        </p>
      </div>
    </div>
  );
}
