import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { iconMarkup, type IconName } from "./Icons";
import type { Marker as MapMarker, Pin, RegionConfig } from "../types";

/*
 * Tiles come from a fork that commits them to the repo, served
 * through jsDelivr: CORS enabled, no hotlink protection, proper CDN caching.
 * witcher3map.com's own server 403s any cross-origin referer.
 */
/**
 * How close to sit when the map is pointed at a particular place. One step in
 * from the zoom that fills the frame: enough to read the surroundings, where
 * two steps shows little but the pin itself.
 */
function focusZoom(map: L.Map, config: RegionConfig) {
  return Math.min(map.getMinZoom() + 1, config.maxZoom);
}

/** the shallowest zoom at which the fork publishes a complete tile grid */
const FULL_TILES = 3;

/*
 * The zoom the always-on backdrop layer stops at. Four is a 4x upscale at a
 * region's deepest zoom — soft, but unmistakably the right ground — and at
 * that level the whole phone frame is one or two tiles. Regions whose pyramid
 * is shallower than this fall back to their own second-deepest level.
 */
const BASE_ZOOM = 4;

/** first gap before a refused tile is asked for again; it doubles from here */
const TILE_RETRY_MS = 400;
/** the gap stops growing here, so a tile keeps trying without hammering the CDN */
const TILE_RETRY_MAX_MS = 10_000;
/** attempts a tile makes before the "no backdrop" notice appears — it keeps trying after */
const TILE_RETRIES_BEFORE_NOTICE = 4;

/*
 * The psychodracon fork this used to point at was deleted some time before
 * 14 Nov 2026 and every tile now 404s — the map only kept working on an
 * installed app because the service worker caches tiles for 60 days.
 *
 * root-BB is another fork of the same project carrying the same 16k tiles and
 * the same mapdata at the same paths, so it is a drop-in replacement.
 *
 * georgekoul13/witcher3map-tiles is our own fork of it, kept so the tiles can
 * never be taken away again — switching to it is this one line. It is NOT the
 * live source, because jsDelivr warms its cache one file at a time and a fork
 * nobody has requested yet refuses cold tiles outright: measured against
 * root-BB, cold tiles there came back 403 and stayed 403 through all three
 * retries below, which is precisely the black square this map used to show.
 * Prefer it only once root-BB is actually gone, and expect it to be patchy
 * until real traffic has warmed it.
 */
const TILES = "https://cdn.jsdelivr.net/gh/root-BB/witcher3map@master/files/maps";

export const CATEGORY_ICON: Record<string, IconName> = {
  "Merchant": "merchant",
  "Innkeep": "innkeep",
  "Blacksmith": "blacksmith",
  "Armourer": "armourer",
  "Herbalist": "herbalist",
  "Barber": "barber",
  "Signpost": "signpost",
  "Entrance": "entrance",
  "Harbor": "harbor",
  "Guarded treasure": "guarded-treasure",
  "Hidden treasure": "hidden-treasure",
  "Smuggler's cache": "smugglers-cache",
  "Spoils of war": "spoils-of-war",
  "Bandit camp": "bandit-camp",
  "Monster nest": "monster-nest",
  "Monster den": "monster-den",
  "Vineyard infestation": "vineyard-infestation",
  "Hanse base": "hanse-base",
  "Contract": "contract",
  "Grindstone": "grindstone",
  "Armourer's table": "armourers-table",
  "Alchemy supplies": "alchemy-supplies",
  "Point of interest": "point-of-interest",
  // categories that arrived with the fork re-extraction
  "Treasure": "hidden-treasure",
  "Hollow": "hidden-treasure",
  "Honeycomb": "alchemy-supplies",
  "Boat": "harbor",
  "Scavenger": "quest-scavenger-hunt",
  "Event": "quest-chance-encounter",
  "Gwentquest": "gwent-card",
  "Abandoned site": "abandoned-site",
  "Place of power": "place-of-power",
  "Notice board": "notice-board",
  "Person in distress": "person-in-distress",
  "Child": "child",
  "Brothel": "brothel",
  "Signal fire": "signal-fire",
  "Gwent card": "gwent-card",
  "Side quest": "side-quest",
};

/** Colour groups the categories even though each has its own shape. */
const CATEGORY_COLOR: Record<string, string> = {
  "Merchant": "#ffd966", "Innkeep": "#ffd966", "Blacksmith": "#ffd966",
  "Armourer": "#ffd966", "Herbalist": "#ffd966", "Barber": "#ffd966",
  "Signpost": "#9aa0a6", "Entrance": "#9aa0a6", "Harbor": "#9aa0a6",
  "Guarded treasure": "#93c47d", "Hidden treasure": "#93c47d",
  "Smuggler's cache": "#93c47d", "Spoils of war": "#93c47d",
  "Bandit camp": "#cc8844", "Monster nest": "#cc8844", "Monster den": "#cc8844",
  "Vineyard infestation": "#cc8844", "Hanse base": "#cc8844", "Contract": "#cc8844",
  "Grindstone": "#3d85c6", "Armourer's table": "#3d85c6",
  "Alchemy supplies": "#7fd1c1",
  "Place of power": "#8e7cc3", "Signal fire": "#8e7cc3",
  "Notice board": "#f6b26b", "Side quest": "#f6b26b",
  "Person in distress": "#e06666", "Child": "#e06666", "Brothel": "#e06666",
  "Gwent card": "#a4c2f4",
  "Point of interest": "#b0a99a", "Abandoned site": "#b0a99a",
  "Treasure": "#93c47d", "Hollow": "#93c47d",
  "Honeycomb": "#7fd1c1", "Boat": "#9aa0a6",
  "Scavenger": "#f6b26b", "Event": "#f6b26b", "Gwentquest": "#a4c2f4",
};

export const colorFor = (category: string) =>
  CATEGORY_COLOR[category] ?? "#b0a99a";

interface Props {
  region: string;
  config: RegionConfig;
  markers: MapMarker[];
  found: Record<string, boolean>;
  onToggleFound: (id: string) => void;
  selected: MapMarker | null;
  onSelect: (marker: MapMarker | null) => void;
  hiddenCategories: Set<string>;
  hideFound: boolean;
  /** marker ids that a quest points at, drawn with a ring */
  linkedIds: Set<string>;
  /** when set, clicking a marker links it to this quest instead of opening it */
  linking: { questId: string; questName: string } | null;
  /** where the active quest is, when it has a spot on this map */
  activeMarker: MapMarker | null;
  /**
   * Somewhere to move to on demand — tapping the active-quest card, or
   * "Show on map" in a quest. The nonce is what lets the same place be asked
   * for twice: without a changing value the effect would not fire again.
   */
  focus: { lat: number; lng: number; nonce: number } | null;
  onPick: (markerId: string) => void;
  onCancelPick: () => void;
  pins: Pin[];
  onAddPin: (pin: Omit<Pin, "id" | "createdAt">) => void;
  onDeletePin: (id: string) => void;
  editable: boolean;
}

/*
 * Hold a pin to tick it off without opening anything.
 *
 * 550ms is Android's own long-press timeout. A longer hold reads as a frozen
 * app rather than a gesture, and the pin's own flash is what tells you it
 * fired, so there is nothing to wait out.
 */
const LONG_PRESS_MS = 550;
/** a press that wanders this far was a drag of the map, not a hold */
const LONG_PRESS_SLOP = 10;

function onLongPress(el: HTMLElement, fire: () => void) {
  let timer: number | undefined;
  let from: { x: number; y: number } | null = null;
  /** set while the hold is firing, so the tap that follows it is swallowed */
  let fired = false;

  const cancel = () => {
    window.clearTimeout(timer);
    timer = undefined;
    from = null;
  };

  el.addEventListener("pointerdown", (e) => {
    fired = false;
    from = { x: e.clientX, y: e.clientY };
    timer = window.setTimeout(() => {
      fired = true;
      el.classList.add("held");
      // the one bit of haptics the web gives us; absent on iOS, harmless there
      navigator.vibrate?.(18);
      fire();
      window.setTimeout(() => el.classList.remove("held"), 260);
    }, LONG_PRESS_MS);
  });

  el.addEventListener("pointermove", (e) => {
    if (!from) return;
    if (Math.abs(e.clientX - from.x) > LONG_PRESS_SLOP
      || Math.abs(e.clientY - from.y) > LONG_PRESS_SLOP) cancel();
  });

  el.addEventListener("pointerup", cancel);
  el.addEventListener("pointercancel", cancel);
  el.addEventListener("click", (e) => {
    if (!fired) return;
    // Leaflet's own click handler is on the same element, so stop it here
    e.stopPropagation();
    e.preventDefault();
    fired = false;
  }, true);
}

export default function MapView({
  region, config, markers, found, onToggleFound, selected, onSelect,
  linkedIds, linking, onPick, onCancelPick, activeMarker, focus,
  hiddenCategories, hideFound, pins, onAddPin, onDeletePin, editable,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const editableRef = useRef(editable);
  editableRef.current = editable;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const linkingRef = useRef(linking);
  linkingRef.current = linking;
  /*
   * Two-tap pins: the first tap names the thing, the second opens the drawer.
   * A phone has no hover, so without this the only way to find out what a pin
   * is would be to open it — and at Velen's density that is a lot of opening
   * and closing. previewRef holds the pin currently naming itself.
   */
  const previewRef = useRef<string | null>(null);
  /** read inside the map effect, which does not re-run when the quest changes */
  const activeRef = useRef(activeMarker);
  activeRef.current = activeMarker;
  /*
   * Where we were last asked to look, and whether we have been there yet.
   * Opening a panel unmounts the map, so "go to this marker" has to survive
   * the remount — the deferred fit below runs after every effect and would
   * otherwise put the view straight back on the active quest.
   */
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const appliedFocus = useRef<number | null>(null);
  const markerRefs = useRef(new Map<string, L.Marker>());

  const clearPreview = () => {
    const prev = previewRef.current;
    if (prev) markerRefs.current.get(prev)?.closeTooltip();
    previewRef.current = null;
  };
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const onToggleFoundRef = useRef(onToggleFound);
  onToggleFoundRef.current = onToggleFound;
  const [draft, setDraft] = useState<{ lat: number; lng: number } | null>(null);
  const [label, setLabel] = useState("");
  const [tilesFailed, setTilesFailed] = useState(false);

  /**
   * Rebuilt per region: Velen, Toussaint and Kaer Morhen are flat pixel maps
   * (CRS.Simple) while Skellige and White Orchard use the default geographic
   * CRS, and Leaflet can't change a map's CRS after construction.
   */
  useEffect(() => {
    if (!hostRef.current) return;
    const box = L.latLngBounds(config.sWest, config.nEast);

    /*
     * Stock CRS.Simple transforms latitude to NEGATIVE y, so Leaflet asks for
     * tiles at y = -1..-8 and every request 404s. Shifting the origin by the
     * region's north bound keeps y positive with north still at the top:
     *   y = north - lat   ->  lat=north maps to 0, lat=0 maps to north.
     * The tiles themselves are TMS (row 0 at the bottom), confirmed by
     * stitching zoom 2 and matching Novigrad against the marker data.
     */
    const crs = config.simple
      ? L.Util.extend({}, L.CRS.Simple, {
          transformation: new L.Transformation(1, 0, -1, config.nEast[0]),
        })
      : L.CRS.EPSG3857;

    const map = L.map(hostRef.current, {
      crs,
      minZoom: FULL_TILES,
      maxZoom: config.maxZoom,
      zoomSnap: 0.25,
      attributionControl: false,
      // pinch and double-tap are the gestures on a phone; the +/- buttons
      // were only taking up a corner of the map
      zoomControl: false,
      maxBoundsViscosity: 1,
    });

    setTilesFailed(false);
    const template = `${TILES}/${config.path}/{z}/{x}/{y}.jpg`;

    /*
     * The backdrop is two layers, not one.
     *
     * Leaflet drops the coarse tile under a finer one as soon as the finer one
     * settles, and a failed request settles it just as a successful one does —
     * so a single refused tile at deep zoom leaves a hole with nothing behind
     * it. Retrying helps only while the retry is in flight; once the view has
     * moved on, the terrain underneath is already gone.
     *
     * So a second layer sits permanently below, pinned at BASE_ZOOM: it never
     * asks for anything deeper, and at full zoom the whole frame is one or two
     * tiles it has long since cached. A hole in the detail layer now shows
     * blurry-but-real ground instead of a dark square, which also means a
     * patchy connection degrades the map's sharpness rather than breaking it.
     */
    const baseZoom = Math.min(BASE_ZOOM, config.maxZoom - 1);
    const base = L.tileLayer(template, {
      noWrap: true,
      bounds: box,
      minZoom: FULL_TILES,
      maxZoom: config.maxZoom,
      maxNativeZoom: baseZoom,
      zIndex: 1,
    });

    const tiles = L.tileLayer(template, {
      noWrap: true,
      bounds: box,
      minZoom: FULL_TILES,
      maxZoom: config.maxZoom,
      zIndex: 2,
    });
    /*
     * The tiles are TMS (y counts up from the south), but Leaflet's own `tms`
     * option flips against `_globalTileRange`, which it can only work out from
     * a bounded CRS. The flat regions use a custom CRS.Simple with no bounds,
     * so there the flip silently did nothing and rows were drawn in reverse —
     * the map looked almost right but never joined up across tile seams.
     * Doing the flip here keeps every region on the same, explicit rule.
     */
    const tileUrl = (coords: L.Coords) => {
      const span = Math.pow(2, coords.z);
      /*
       * Rows to flip against. The geographic maps sit in the usual global
       * grid, but the flat ones publish only their own rows starting at 0, so
       * flipping those against the global grid asks for tiles that were never
       * published — which is why Kaer Morhen and Toussaint came back with
       * holes once the flip was switched on.
       *
       * The same two rules cover the three side maps: the source's own site
       * picks CRS.Simple for exactly the maps we call flat, so matching that
       * list is all it takes.
       */
      const rows = config.simple
        ? Math.ceil((span * config.nEast[0]) / 256)
        : span;
      return L.Util.template(template, {
        x: coords.x,
        y: rows - 1 - coords.y,
        z: coords.z,
      });
    };
    base.getTileUrl = tileUrl;
    tiles.getTileUrl = tileUrl;

    type Pending = HTMLImageElement & { _retries?: number; _wait?: number };
    const pending = new Set<Pending>();
    let errors = 0;

    /*
     * Giving up is what makes the hole. Leaflet keeps the coarser tile under a
     * finer one until every tile of the new level has settled, and an error
     * settles a tile just as a success does — so the moment the last retry
     * fails, the blurry-but-real terrain underneath is dropped and the square
     * goes dark. Retrying forever, with a gap that grows to TILE_RETRY_MAX_MS,
     * keeps the tile unsettled, which keeps that parent on screen. Panning
     * away removes the tile from the DOM and the retry stops on its own.
     */
    const retry = (img: Pending) => {
      const tries = (img._retries ?? 0) + 1;
      img._retries = tries;
      // the broken-image glyph is worse than nothing while we wait
      img.style.visibility = "hidden";
      pending.add(img);
      const gap = Math.min(TILE_RETRY_MS * 2 ** (tries - 1), TILE_RETRY_MAX_MS);
      img._wait = window.setTimeout(() => {
        pending.delete(img);
        if (!img.isConnected) return;   // the view moved on while we waited
        /*
         * The same URL every time, deliberately: a cache-busting query would
         * end the URL in something other than .jpg and quietly stop the
         * service worker storing the tile for offline use.
         */
        const url = img.src;
        img.src = "";
        img.src = url;
      }, gap);
    };

    base.on("tileerror", (e) => retry(e.tile as Pending));
    base.on("tileload", (e) => {
      (e.tile as HTMLImageElement).style.visibility = "";
    });
    tiles.on("tileerror", (e) => {
      const img = e.tile as Pending;
      if ((img._retries ?? 0) + 1 === TILE_RETRIES_BEFORE_NOTICE && ++errors > 4)
        setTilesFailed(true);
      retry(img);
    });
    tiles.on("tileload", (e) => {
      (e.tile as HTMLImageElement).style.visibility = "";
      errors = 0;
      setTilesFailed(false);   // the backdrop came back; drop the notice
    });

    // coming back from a dead spot should not wait out a ten-second backoff
    const wake = () => {
      for (const img of [...pending]) {
        window.clearTimeout(img._wait);
        pending.delete(img);
        if (!img.isConnected) continue;
        img._retries = 1;
        const url = img.src;
        img.src = "";
        img.src = url;
      }
    };
    window.addEventListener("online", wake);
    base.addTo(map);
    tiles.addTo(map);

    /*
     * fitBounds "contains" the map, which on a tall phone frame leaves dead
     * space above and below. Cover instead: take the zoom that fits, then step
     * up until the shorter axis is filled too, capped at the deepest zoom the
     * tiles exist at. A wide region (White Orchard spans 225° by 85°) can't
     * cover a tall frame even at maxZoom, so it still letterboxes — centred,
     * which reads as the map's shape rather than as a bug.
     */
    const fitView = () => {
      // the retry below can land after a region change has torn this map down
      if (!map.getContainer()?.isConnected) return;
      map.invalidateSize();
      const contain = map.getBoundsZoom(box, false);
      const size = map.getSize();
      const nw = map.project(box.getNorthWest(), contain);
      const se = map.project(box.getSouthEast(), contain);
      const scale = Math.max(
        size.x / Math.abs(se.x - nw.x),
        size.y / Math.abs(se.y - nw.y),
      );
      /*
       * The zoom that fills the frame — but never below FULL_TILES. The fork
       * ships an incomplete grid at zoom 2 (White Orchard has no x=2 column
       * there, though zoom 3 covers the whole of its bounds), so zooming out
       * that far shows blank where tiles simply were not published.
       */
      const cover = Math.min(
        Math.max(contain + Math.log2(scale), FULL_TILES),
        config.maxZoom,
      );
      // stop them pinching back out past it, rather than letting the gap appear
      // and snapping back afterwards
      map.setMinZoom(cover);

      /*
       * Somewhere you asked for beats the quest you are on: picking a place
       * out of search, or "Show on map", means you want to see that, not the
       * thing the guide says is next.
       */
      const want = focusRef.current;
      if (want) {
        /* mark it spent either way: the effect below must not then animate
           to the place we have just jumped to */
        appliedFocus.current = want.nonce;
        map.setView([want.lat, want.lng], focusZoom(map, config), { animate: false });
        map.setMaxBounds(box);
        return;
      }

      // open on the quest when there is one, rather than on the whole region
      const onOpen = activeRef.current;
      if (onOpen) {
        map.setView([onOpen.lat, onOpen.lng], focusZoom(map, config), { animate: false });
        centredOn.current = onOpen.id;
        map.setMaxBounds(box);
        return;
      }

      /*
       * Not box.getCenter(): in Mercator the mid-latitude is not the mid-pixel,
       * so on the geographic regions centring there leaves a sliver of empty
       * at one edge. Centre on the projected midpoint instead.
       */
      const a = map.project(box.getNorthWest(), cover);
      const b = map.project(box.getSouthEast(), cover);
      const middle = map.unproject(a.add(b).divideBy(2), cover);
      map.setView(middle, cover, { animate: false });
      // only now is it safe to fence panning: bounds set before this clamp the
      // covered view back off-centre
      // a hard edge rather than an elastic one: with the view always smaller
      // than the map, there is never a reason to pan off it
      map.setMaxBounds(box);
    };
    fitView();
    // the container is often still settling on first paint
    const refit = requestAnimationFrame(fitView);

    // once the map has been panned or zoomed, the view is theirs to keep
    let touched = false;
    map.on("dragstart zoomstart", () => { touched = true; });
    layerRef.current = L.layerGroup().addTo(map);
    routeRef.current = L.layerGroup().addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (linkingRef.current) return;
      clearPreview();
      onSelectRef.current(null);
      if (!editableRef.current) return;
      setDraft({ lat: +e.latlng.lat.toFixed(3), lng: +e.latlng.lng.toFixed(3) });
      setLabel("");
    });
    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      if (!hostRef.current?.offsetParent) return;
      map.invalidateSize({ animate: false });
      // the box changes height when the active-quest card appears, which
      // leaves the first fit off-centre
      if (!touched) fitView();
    });
    ro.observe(hostRef.current);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(refit);
      window.removeEventListener("online", wake);
      // a tile waiting out its backoff would otherwise fire into a dead map
      for (const img of pending) window.clearTimeout(img._wait);
      pending.clear();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      routeRef.current = null;
    };
  }, [region, config]);

  const routeRef = useRef<L.LayerGroup | null>(null);
  const centredOn = useRef<string | null>(null);

  const visible = useMemo(
    () => markers.filter((m) => pinVisible(m, hiddenCategories, hideFound, found)),
    [markers, hiddenCategories, hideFound, found]);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    markerRefs.current.clear();
    previewRef.current = null;

    const badge = (cat: string, color: string, extra = "", level?: number) =>
      L.divIcon({
        className: `pin-marker ${extra}`,
        html: `<span class="pin-dot" style="--pin:${color}">${
          iconMarkup(CATEGORY_ICON[cat] ?? "point-of-interest", color, 15)}${
          level ? `<i class="pin-lvl">${level}</i>` : ""}</span>`,
        iconSize: [24, 24], iconAnchor: [12, 12],
      });

    for (const m of visible) {
      const isFound = !!found[m.id];
      const color = isFound ? "#6b6253" : colorFor(m.category);
      const topLevel = m.levels?.length ? Math.max(...m.levels) : undefined;
      const parts = [m.name ?? m.category];
      if (m.name) parts.push(m.category);
      if (m.levels?.length) parts.push(`lvl ${m.levels.join(" & ")}`);
      if (m.monsters?.length) parts.push(m.monsters.join(", "));
      if (isFound) parts.push("found");
      const marker = L.marker([m.lat, m.lng], {
        icon: badge(m.category, color,
          [isFound && "found", selected?.id === m.id && "selected",
           linkedIds.has(m.id) && "linked"].filter(Boolean).join(" "),
          topLevel),
        keyboard: false,
      })
        .on("click", () => {
          if (linkingRef.current) { onPickRef.current(m.id); return; }
          if (previewRef.current === m.id) {
            clearPreview();
            onSelect(m);
            return;
          }
          clearPreview();
          previewRef.current = m.id;
          marker.openTooltip();
        })
        /* Leaflet takes a tooltip string as HTML. Nothing in the current
           2,883 markers contains a tag, but the names come from a fork we
           re-import, so they are escaped rather than trusted. */
        .bindTooltip(escapeHtml(parts.join(" · ")),
                     { direction: "top", offset: [0, -14] })
        .addTo(layer);
      // Leaflet opens tooltips on hover; a phone has none, so drive it from the
      // tap instead and keep both platforms on the same two-tap behaviour
      marker.off("mouseover").off("mouseout");
      // hold the pin to tick it off, without the preview-then-drawer detour
      const el = marker.getElement();
      if (el) {
        onLongPress(el, () => {
          if (linkingRef.current) return;   // the map is being used to pick a spot
          clearPreview();
          onToggleFoundRef.current(m.id);
        });
      }
      markerRefs.current.set(m.id, marker);
    }

    for (const pin of pins.filter((p) => p.map === region)) {
      const color = colorFor(pin.category);
      L.marker([pin.y, pin.x], { icon: badge(pin.category, color, "custom") })
        .bindPopup(`<strong>${escapeHtml(pin.label)}</strong>
          <div class="pin-actions"><button data-act="delete">Delete</button></div>`)
        .on("popupopen", (e) => {
          (e as L.PopupEvent).popup.getElement()
            ?.querySelector('[data-act="delete"]')
            ?.addEventListener("click", () => {
              onDeletePin(pin.id);
              mapRef.current?.closePopup();
            });
        })
        .addTo(layer);
    }
  }, [visible, found, pins, region, selected, onSelect, onDeletePin, linkedIds]);

  useEffect(() => {
    const layer = routeRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!activeMarker) return;

    L.marker([activeMarker.lat, activeMarker.lng], {
      icon: L.divIcon({ className: "route-pin", html: "<span></span>",
                        iconSize: [30, 38], iconAnchor: [15, 38] }),
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(layer);
  }, [activeMarker, region]);

  /*
   * Move to the quest when it changes — finishing one should carry the map to
   * the next rather than leave you to find it. Not on every render: once they
   * have panned somewhere, that is where they want to be.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeMarker) return;
    if (centredOn.current === activeMarker.id) return;
    centredOn.current = activeMarker.id;
    map.setView([activeMarker.lat, activeMarker.lng], focusZoom(map, config), {
      animate: true,
    });
  }, [activeMarker, config]);

  /*
   * Move where you were asked to. `region` is in the deps because switching
   * map rebuilds the Leaflet instance: a focus set in the same tick as the
   * region would otherwise be applied to a map that no longer exists.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    if (appliedFocus.current === focus.nonce) return;   // the fit already went
    appliedFocus.current = focus.nonce;
    map.setView([focus.lat, focus.lng], focusZoom(map, config), { animate: true });
  }, [focus, region, config]);

  return (
    <div className="map-wrap">
      <div ref={hostRef} className="map-host" key={region} />
      {linking && (
        <div className="pick-banner">
          <div>
            <span>Pick a location for</span>
            <strong>{linking.questName}</strong>
          </div>
          <button onClick={onCancelPick}>Cancel</button>
        </div>
      )}
      {tilesFailed && (
        /* role=status: this appears on its own while you wait, with nothing
           else announcing that the map has stopped arriving */
        <div className="map-empty" role="status">
          <strong>Waiting for the map</strong>
          <span>
            The backdrop isn't loading right now. Markers are positioned
            correctly, and the tiles keep retrying on their own.
          </span>
        </div>
      )}
      {draft && (
        <div className="pin-form">
          <div className="pin-form-head">New pin <span>{draft.lat}, {draft.lng}</span></div>
          <input autoFocus placeholder="Label" value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                onAddPin({
                  map: region, x: draft.lng, y: draft.lat,
                  label: label.trim() || "Pin", category: "Point of interest",
                  questId: null, found: false,
                });
                setDraft(null);
              }
              if (e.key === "Escape") setDraft(null);
            }} />
          <div className="pin-form-actions">
            <button onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Whether a pin survives the two map filters.
 *
 * Exported because the Pins screen prints "412 of 1,301 showing", and a count
 * worked out separately from the filter it describes is a count that will
 * eventually disagree with the map.
 */
export function pinVisible(
  m: { category: string; id: string },
  hidden: Set<string>,
  hideFound: boolean,
  found: Record<string, boolean>,
) {
  return !hidden.has(m.category) && !(hideFound && found[m.id]);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
