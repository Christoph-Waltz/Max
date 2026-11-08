import { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { HeaderWithSearch } from "../components/Header";
import { FooterMinimal } from "../components/Footer";
import favicon from "../assets/favicon.png";
import styles from "./css/Models.module.scss";

const LETTERS = ["All", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"];
const cap = v => v.charAt(0).toUpperCase() + v.slice(1);

const TYPES = ["babe", "milf", "petite"].map(v => [v, cap(v)]);
const RANKS = ["mature", "naughty", "slut"].map(v => [v, cap(v)]);
const BOOBS = [["big", "Big tits"], ["natural", "Natural"], ["small", "Small"]];
const PUSSY_OPTS = [["clean", "Clean"], ["bush", "Bush"], ["hairy", "Hairy"]];
const ASS_OPTS = [["fat", "Fat ass"], ["big", "Big ass"], ["tiny", "Tiny ass"]];
const SORTS = [["alpha", "Alphabetical"], ["modified", "Date modified"], ["scenes", "Number of scenes"]];
const PAGE_SIZE = 18; // 3 rows at 6 columns
const DIRS = [["asc", "Ascending"], ["desc", "Descending"]];
// direction applied when a sort option is first picked (user can flip it afterwards)
const DEFAULT_DIR = { alpha: "asc", modified: "desc", scenes: "desc" };

// ─── Dropdown pill ────────────────────────────────────────────────────────────
function FilterDropdown({ title, value, options, name, onToggle }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    // Close on outside click / Escape
    useEffect(() => {
        if (!open) return;
        const onDown = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        const onKey = e => { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const selected = options.find(([v]) => v === value);

    return (
        <div className={styles["dropdown"]} ref={ref}>
            <button
                className={`${styles["dropdown__btn"]} ${selected ? styles["dropdown__btn--active"] : ""} ${open ? styles["dropdown__btn--open"] : ""}`}
                onClick={() => setOpen(o => !o)}
                aria-haspopup="listbox"
                aria-expanded={open}
            >
                <span>{title}</span>
                {selected && <span className={styles["dropdown__btn-value"]}>{selected[1]}</span>}
                <svg className={styles["dropdown__btn-chevron"]} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 3.5 5 6.5 8 3.5" />
                </svg>
            </button>

            {open && (
                <ul className={styles["dropdown__menu"]} role="listbox" onClick={() => setOpen(false)}>
                    {options.map(([v, l]) => (
                        <FilterItem key={v} label={l} name={name} value={v} checked={value === v} onToggle={onToggle} />
                    ))}
                </ul>
            )}
        </div>
    );
}

// ─── Sort dropdown (own column on the right of the bar) ───────────────────────
function SortDropdown({ sort, dir, onSort, onDir }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return;
        const onDown = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        const onKey = e => { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const selected = SORTS.find(([v]) => v === sort);

    return (
        <div className={styles["bar__sort"]}>
            <div className={styles["dropdown"]} ref={ref}>
                <button
                    className={`${styles["dropdown__btn"]} ${selected ? styles["dropdown__btn--active"] : ""} ${open ? styles["dropdown__btn--open"] : ""}`}
                    onClick={() => setOpen(o => !o)}
                    aria-haspopup="listbox"
                    aria-expanded={open}
                >
                    <svg className={styles["dropdown__btn-icon"]} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                        <line x1="2" y1="4" x2="14" y2="4" />
                        <line x1="4" y1="8" x2="12" y2="8" />
                        <line x1="6" y1="12" x2="10" y2="12" />
                    </svg>
                    <span>{selected ? selected[1] : "Sort"}</span>
                    {selected && <span className={styles["dropdown__btn-value"]}>{dir === "asc" ? "↑" : "↓"}</span>}
                </button>

                {open && (
                    <ul className={`${styles["dropdown__menu"]} ${styles["dropdown__menu--right"]}`} role="listbox">
                        <li className={styles["dropdown__label"]}>Sort by</li>
                        {SORTS.map(([v, l]) => (
                            <FilterItem
                                key={v}
                                label={l}
                                name="sort"
                                value={v}
                                checked={sort === v}
                                onToggle={(_, val) => onSort(sort === val ? "" : val)}
                            />
                        ))}

                        <li className={styles["dropdown__divider"]} role="separator" />

                        <li className={styles["dropdown__label"]}>Order</li>
                        {DIRS.map(([v, l]) => (
                            <FilterItem
                                key={v}
                                label={l}
                                name="dir"
                                value={v}
                                checked={dir === v}
                                onToggle={(_, val) => onDir(val)}
                            />
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

// ─── Pagination: « 5 6 [7] 8 9 » (« / » jump to first / last) ─────────────────
function Pagination({ page, totalPages, onChange }) {
    if (totalPages <= 1) return null;

    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    const end = Math.min(totalPages, start + 4);
    const pages = Array.from({ length: end - start + 1 }, (_, i) => start + i);

    return (
        <nav className={styles["pagination"]} aria-label="Pagination">
            <button
                className={styles["pagination__btn"]}
                onClick={() => onChange(1)}
                disabled={page === 1}
                aria-label="First page"
            >
                <svg className={styles["pagination__icon"]} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M9 4 3 10l6 6" />
                    <path d="M17 4l-6 6 6 6" />
                </svg>
            </button>

            {pages.map(p => (
                <button
                    key={p}
                    className={`${styles["pagination__btn"]} ${p === page ? styles["pagination__btn--active"] : ""}`}
                    onClick={() => onChange(p)}
                    aria-current={p === page ? "page" : undefined}
                    aria-label={`Page ${p}`}
                >
                    {p}
                </button>
            ))}

            <button
                className={styles["pagination__btn"]}
                onClick={() => onChange(totalPages)}
                disabled={page === totalPages}
                aria-label="Last page"
            >
                <svg className={styles["pagination__icon"]} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M3 4l6 6-6 6" />
                    <path d="M11 4l6 6-6 6" />
                </svg>
            </button>
        </nav>
    );
}

// ─── Filter item (menu row / flag chip content) ───────────────────────────────
function FilterItem({ label, name, value, type = "radio", checked, onToggle }) {
    return (
        <li
            className={styles["filter-item"]}
            role="option"
            aria-selected={checked}
            onClick={() => onToggle(name, value)}
        >
            <span className={`${styles["filter-item__indicator"]} ${styles[`filter-item__indicator--${type}`]} ${checked ? styles["filter-item__indicator--checked"] : ""}`} />
            <span className={`${styles["filter-item__label"]} ${checked ? styles["filter-item__label--checked"] : ""}`}>
                {label}
            </span>
        </li>
    );
}

// ─── Flag chip (Tattoo / Piercing / Clean) ────────────────────────────────────
function FlagChip({ label, name, checked, onToggle }) {
    return (
        <button
            className={`${styles["chip"]} ${checked ? styles["chip--active"] : ""}`}
            onClick={() => onToggle(name, name)}
            aria-pressed={checked}
        >
            {label}
        </button>
    );
}

// ─── Model card ───────────────────────────────────────────────────────────────
function ModelCard({ model }) {
    const scenes = model.sceneId?.length ?? 0;
    return (
        <Link
            className={styles["model-card"]}
            to={`/model/${encodeURIComponent(model.name)}`}
        >
            <img
                src={model.portrait}
                alt={model.name}
                className={styles["model-card__photo"]}
                loading="lazy"
            />
            <div className={styles["model-card__shade"]} />
            <div className={styles["model-card__info"]}>
                <span className={styles["model-card__name"]}>{model.name}</span>
                <span className={styles["model-card__meta"]}>
                    {scenes === 0 ? "No scenes" : `${scenes} ${scenes === 1 ? "scene" : "scenes"}`}
                </span>
            </div>
        </Link>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function ModelsPage() {
    const [models, setModels] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchParams, setSearchParams] = useSearchParams();

    const [search, setSearch] = useState(searchParams.get("search") ?? "");
    const [letter, setLetter] = useState(searchParams.get("letter") ?? "All");
    const [type, setType] = useState(searchParams.get("type") ?? "");
    const [rank, setRank] = useState(searchParams.get("rank") ?? "");
    const [boobs, setBoobs] = useState(searchParams.get("tits") ?? "");
    const [pussy, setPussy] = useState(searchParams.get("pussy") ?? "");
    const [ass, setAss] = useState(searchParams.get("ass") ?? "");
    const [tattoo, setTattoo] = useState(searchParams.get("tattoo") === "1");
    const [piercing, setPiercing] = useState(searchParams.get("piercing") === "1");
    const [clean, setClean] = useState(searchParams.get("clean") === "1");
    const [page, setPage] = useState(Math.max(1, parseInt(searchParams.get("page"), 10) || 1));
    const [sort, setSort] = useState(searchParams.get("sort") ?? "");
    const [dir, setDir] = useState(searchParams.get("dir") === "desc" ? "desc" : (searchParams.get("sort") ? DEFAULT_DIR[searchParams.get("sort")] ?? "asc" : "asc"));

    // ── Title work & Fetch ─────────────────────────────────────────────────────
    useEffect(() => {
        let link = document.querySelector("link[rel='icon']");
        link.href = favicon;
        document.title = "Max — Browse Profiles of Top Models";

        const controller = new AbortController();
        axios
            .get("/api/models", { signal: controller.signal })
            .then(res => { setModels(res.data); setLoading(false); })
            .catch(err => { if (!axios.isCancel(err)) { setError(err.message); setLoading(false); } });
        return () => controller.abort();
    }, []);

    // ── Sync → URL ─────────────────────────────────────────────────────────────
    useEffect(() => {
        const params = {};
        if (search) params.search = search;
        if (letter !== "All") params.letter = letter;
        if (type) params.type = type;
        if (rank) params.rank = rank;
        if (boobs) params.tits = boobs;
        if (pussy) params.pussy = pussy;
        if (ass) params.ass = ass;
        if (tattoo) params.tattoo = "1";
        if (piercing) params.piercing = "1";
        if (clean) params.clean = "1";
        if (sort) { params.sort = sort; params.dir = dir; }
        if (page > 1) params.page = String(page);
        setSearchParams(params, { replace: true });
    }, [search, letter, type, rank, boobs, pussy, ass, tattoo, piercing, clean, sort, dir, page, setSearchParams]);

    const handleSearch = e => {
        setSearch(e.target.value);
        if (e.target.value.trim()) {
            setType(""); setRank(""); setBoobs(""); setPussy(""); setAss("");
            setTattoo(false); setPiercing(false); setClean(false); setLetter("All");
        }
    };

    const toggleRadio = useCallback((name, value) => {
        if (name === "tattoo") { setTattoo(v => !v); setClean(false); return; }
        if (name === "piercing") { setPiercing(v => !v); setClean(false); return; }
        if (name === "clean") { setClean(v => { if (!v) { setTattoo(false); setPiercing(false); } return !v; }); return; }
        const map = {
            type: [type, setType],
            rank: [rank, setRank],
            tits: [boobs, setBoobs],
            pussy: [pussy, setPussy],
            ass: [ass, setAss],
        };
        const [cur, set] = map[name];
        set(cur === value ? "" : value);
    }, [type, rank, boobs, pussy, ass]);

    const clearAll = () => {
        setSearch(""); setType(""); setRank(""); setBoobs(""); setPussy(""); setAss("");
        setTattoo(false); setPiercing(false); setClean(false); setLetter("All");
        setSort(""); setDir("asc");
    };

    // ── Filter ─────────────────────────────────────────────────────────────────
    const filtered = models.filter(m => {
        if (letter !== "All" && !m.name.toLowerCase().startsWith(letter.toLowerCase())) return false;
        if (search && !m.name.toLowerCase().includes(search.toLowerCase())) return false;
        if (type && m.type?.toLowerCase() !== type) return false;
        if (rank && m.rank?.toLowerCase() !== rank) return false;
        if (boobs && m.tits !== boobs) return false;
        if (pussy && m.pussy !== pussy) return false;
        if (ass && m.ass !== ass) return false;
        if (tattoo && !m.tattoo) return false;
        if (piercing && !m.piercing) return false;
        if (clean && (m.tattoo || m.piercing)) return false;
        return true;
    });

    // ── Sort (applies to the filtered results only) ────────────────────────────
    const mul = dir === "desc" ? -1 : 1;
    const sorted = [...filtered].sort((a, b) => {
        let r = 0;
        if (sort === "alpha") r = a.name.localeCompare(b.name) * mul;
        else if (sort === "modified") r = (new Date(a.updatedAt) - new Date(b.updatedAt)) * mul;
        else if (sort === "scenes") r = ((a.sceneId?.length ?? 0) - (b.sceneId?.length ?? 0)) * mul;
        return r || (sort ? a.name.localeCompare(b.name) : 0);
    });

    // ── Pagination ─────────────────────────────────────────────────────────────
    // Any change to filters / search / letter / sort sends us back to page 1
    const filterKey = JSON.stringify([search, letter, type, rank, boobs, pussy, ass, tattoo, piercing, clean, sort, dir]);
    const [prevKey, setPrevKey] = useState(filterKey);
    if (prevKey !== filterKey) {
        setPrevKey(filterKey);
        setPage(1);
    }

    const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const paged = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    // A stale ?page= beyond the last page (once data has loaded) snaps back
    useEffect(() => {
        if (!loading && page > totalPages) setPage(totalPages);
    }, [loading, page, totalPages]);

    const goToPage = p => {
        setPage(p);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleSort = value => {
        setSort(value);
        if (value) setDir(DEFAULT_DIR[value]);
    };

    const hasFilters = letter !== "All" || type || rank || boobs || pussy || ass || tattoo || piercing || clean || search || sort;

    return (
        <>
            <HeaderWithSearch search={search} onSearchChange={handleSearch} />

            <div className={styles["page"]}>

                {/* ══════════════════════════════════ FILTER BAR */}
                <div className={styles["bar"]}>
                  <div className={styles["bar__main"]}>
                    <div className={styles["bar__row"]}>
                        <div className={styles["bar__count"]}>
                            <span className={styles["bar__count-num"]}>{loading ? "—" : filtered.length}</span>
                            <span className={styles["bar__count-label"]}>
                                {filtered.length === 1 ? "model" : "models"}
                            </span>
                        </div>

                        <div className={styles["bar__filters"]}>
                            <FilterDropdown title="Type" name="type" value={type} options={TYPES} onToggle={toggleRadio} />
                            <FilterDropdown title="Rank" name="rank" value={rank} options={RANKS} onToggle={toggleRadio} />
                            <FilterDropdown title="Boobs" name="tits" value={boobs} options={BOOBS} onToggle={toggleRadio} />
                            <FilterDropdown title="Pussy" name="pussy" value={pussy} options={PUSSY_OPTS} onToggle={toggleRadio} />
                            <FilterDropdown title="Ass" name="ass" value={ass} options={ASS_OPTS} onToggle={toggleRadio} />

                            <span className={styles["bar__sep"]} />

                            <FlagChip label="Tattoo" name="tattoo" checked={tattoo} onToggle={toggleRadio} />
                            <FlagChip label="Piercing" name="piercing" checked={piercing} onToggle={toggleRadio} />
                            <FlagChip label="Clean" name="clean" checked={clean} onToggle={toggleRadio} />

                            {hasFilters && (
                                <button className={styles["bar__clear"]} onClick={clearAll}>
                                    Clear all
                                </button>
                            )}
                        </div>
                    </div>

                    <div className={styles["bar__letters"]}>
                        {LETTERS.map(l => (
                            <button
                                key={l}
                                className={`${styles["bar__letters-btn"]} ${letter === l ? styles["bar__letters-btn--active"] : ""}`}
                                onClick={() => setLetter(l)}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                  </div>

                  <SortDropdown sort={sort} dir={dir} onSort={handleSort} onDir={setDir} />
                </div>

                {/* ══════════════════════════════════ MAIN GRID */}
                <main className={styles["main"]}>
                    {loading && (
                        <div className={styles["main__state"]}>
                            <div className={styles["main__state-ring"]} />
                        </div>
                    )}
                    {error && (
                        <p className={`${styles["main__state-msg"]} ${styles["main__state-msg--error"]}`}>
                            Failed to load models.
                        </p>
                    )}
                    {!loading && !error && filtered.length === 0 && (
                        <div className={styles["main__empty"]}>
                            <span className={styles["main__empty-glyph"]}>∅</span>
                            <p className={styles["main__empty-text"]}>No models match your filters.</p>
                        </div>
                    )}
                    {!loading && !error && filtered.length > 0 && (
                        <div className={styles["model-grid"]}>
                            {paged.map(m => (
                                <ModelCard key={m.name} model={m} />
                            ))}
                        </div>
                    )}
                    {!loading && !error && filtered.length > 0 && (
                        <Pagination page={currentPage} totalPages={totalPages} onChange={goToPage} />
                    )}
                </main>

            </div>

            <FooterMinimal />
        </>
    );
}
