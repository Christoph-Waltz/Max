import { useState, useEffect, useMemo, useRef } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { HeaderWithSearch } from "../components/Header";
import { FooterMinimal } from "../components/Footer";
import AddPost from "../modals/AddPost";
import favicon from "../assets/favicon.png";
import styles from "./css/Twitter.module.scss";

// A model gets her own chip once she has this many posts; fewer → "Others"
const MIN_POSTS = 2;

// ─── Helpers ──────────────────────────────────────────────────────────────────
const key = name => name.toLowerCase();

// "A" · "A & B" · "A, B & C"
const formatNames = names =>
    names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;

// ─── Post menu (⋮) ────────────────────────────────────────────────────────────
function PostMenu({ post, onEdit, onDelete }) {
    const [open, setOpen] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const ref = useRef(null);

    // Close on outside click / Escape
    useEffect(() => {
        if (!open) return;
        const shut = () => { setOpen(false); setConfirming(false); };
        const onDown = e => { if (ref.current && !ref.current.contains(e.target)) shut(); };
        const onKey = e => { if (e.key === "Escape") shut(); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const close = () => { setOpen(false); setConfirming(false); };

    return (
        <div className={styles["pc__menu"]} ref={ref}>
            <button
                className={`${styles["pc__menu-btn"]} ${open ? styles["pc__menu-btn--open"] : ""}`}
                onClick={() => { setOpen(o => !o); setConfirming(false); }}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label="Post options"
            >
                <svg viewBox="0 0 16 16" fill="currentColor">
                    <circle cx="8" cy="3" r="1.3" />
                    <circle cx="8" cy="8" r="1.3" />
                    <circle cx="8" cy="13" r="1.3" />
                </svg>
            </button>

            {open && (
                <div className={styles["pc__menu-list"]} role="menu">
                    {confirming ? (
                        <div className={styles["pc__menu-confirm"]}>
                            <p>Delete this post?</p>
                            <div>
                                <button onClick={() => setConfirming(false)}>Cancel</button>
                                <button
                                    className={styles["pc__menu-confirm-danger"]}
                                    onClick={() => { onDelete(post); close(); }}
                                >
                                    Delete
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            <button
                                className={styles["pc__menu-item"]}
                                role="menuitem"
                                onClick={() => { onEdit(post); close(); }}
                            >
                                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M11.5 2.5a1.414 1.414 0 012 2L5 13H3v-2L11.5 2.5z" />
                                </svg>
                                Edit
                            </button>
                            <button
                                className={`${styles["pc__menu-item"]} ${styles["pc__menu-item--danger"]}`}
                                role="menuitem"
                                onClick={() => setConfirming(true)}
                            >
                                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.6 9h6.8L12 4M6.5 6.5v4M9.5 6.5v4" />
                                </svg>
                                Delete
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// ─── Post card ────────────────────────────────────────────────────────────────
function PostCard({ post, index = 0, onEdit, onDelete }) {
    const label = `${post.title} — open post on X`;

    return (
        <div className={styles["pc"]} style={{ "--i": Math.min(index, 20) }}>
            <a
                className={styles["pc__link"]}
                href={post.link}
                target="_blank"
                rel="noreferrer"
                tabIndex={-1}
                aria-hidden="true"
            >
                <div className={styles["pc__thumb"]}>
                    <img src={`${post.cover}?v=${new Date(post.updatedAt).getTime() || 0}`} alt="" loading="lazy" />
                    <div className={styles["pc__thumb-veil"]} />
                    <div className={styles["pc__thumb-cta"]}>
                        <span>
                            View post
                            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M5 11 11 5M6 5h5v5" />
                            </svg>
                        </span>
                    </div>
                </div>
            </a>

            <div className={styles["pc__foot"]}>
                <a
                    className={styles["pc__meta"]}
                    href={post.link}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={label}
                >
                    <h3 className={styles["pc__meta-title"]}>{post.title}</h3>
                    <span className={styles["pc__meta-models"]}>{formatNames(post.models)}</span>
                </a>

                <PostMenu post={post} onEdit={onEdit} onDelete={onDelete} />
            </div>
        </div>
    );
}

// ─── Chip ─────────────────────────────────────────────────────────────────────
function Chip({ label, active, onClick }) {
    return (
        <button
            className={`${styles["chip"]} ${active ? styles["chip--active"] : ""}`}
            onClick={onClick}
            data-active={active}
        >
            {label}
        </button>
    );
}

// Wheel scrolls a chip row sideways; the active chip is centred
function useScrollRow(ref, activeKey, size) {
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const onWheel = e => {
            if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
            e.preventDefault();
            el.scrollLeft += e.deltaY;
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [ref, size]);

    useEffect(() => {
        const el = ref.current;
        const chip = el?.querySelector("[data-active='true']");
        if (!el || !chip) return;
        el.scrollTo({ left: chip.offsetLeft - el.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" });
    }, [ref, activeKey, size]);
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function TwitterPage() {
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [editing, setEditing] = useState(null);
    const [notice, setNotice] = useState("");
    const [searchParams, setSearchParams] = useSearchParams();

    const [search, setSearch] = useState(searchParams.get("search") ?? "");
    const [model, setModel] = useState(searchParams.get("model") ?? "");
    const [others, setOthers] = useState(searchParams.get("others") === "1");
    const [production, setProduction] = useState(searchParams.get("production") ?? "");
    const [dir, setDir] = useState(searchParams.get("sort") === "asc" ? "asc" : "desc");

    const modelRow = useRef(null);
    const productionRow = useRef(null);

    // ── Title work ─────────────────────────────────────────────────────────────
    useEffect(() => {
        let link = document.querySelector("link[rel='icon']");
        link.href = favicon;
        document.title = "Max — Scenes from Twitter";
    }, []);

    // ── Fetch ──────────────────────────────────────────────────────────────────
    useEffect(() => {
        const controller = new AbortController();
        axios
            .get("/api/posts", { signal: controller.signal })
            .then(res => { setPosts(res.data); setLoading(false); })
            .catch(err => { if (!axios.isCancel(err)) { setError(err.message); setLoading(false); } });
        return () => controller.abort();
    }, [reloadKey]);

    // Refresh when a post is added from the header's Add menu
    useEffect(() => {
        const onAdded = () => setReloadKey(k => k + 1);
        window.addEventListener("post-added", onAdded);
        return () => window.removeEventListener("post-added", onAdded);
    }, []);

    // ── Chips ──────────────────────────────────────────────────────────────────
    // Models: everyone with enough posts, most posts first. Productions: all of them.
    const { chips, chipKeys, othersCount, productions } = useMemo(() => {
        const models = new Map();
        const prods = new Map();

        posts.forEach(p => {
            new Set(p.models.map(key)).forEach(k => {
                const name = p.models.find(m => key(m) === k);
                models.set(k, { key: k, name, count: (models.get(k)?.count ?? 0) + 1 });
            });
            if (p.production) {
                const k = key(p.production);
                prods.set(k, { key: k, name: prods.get(k)?.name ?? p.production, count: (prods.get(k)?.count ?? 0) + 1 });
            }
        });

        const byCount = (a, b) => b.count - a.count || a.name.localeCompare(b.name);
        const chips = [...models.values()].filter(c => c.count >= MIN_POSTS).sort(byCount);
        const chipKeys = new Set(chips.map(c => c.key));
        const othersCount = posts.filter(p => p.models.some(m => !chipKeys.has(key(m)))).length;

        return { chips, chipKeys, othersCount, productions: [...prods.values()].sort(byCount) };
    }, [posts]);

    // A selection that no longer has a chip falls back to All
    const activeModel = model && chipKeys.has(key(model)) ? model : "";
    const activeOthers = others && othersCount > 0;
    const activeProduction = production && productions.some(p => p.key === key(production)) ? production : "";

    // ── Sync → URL ─────────────────────────────────────────────────────────────
    useEffect(() => {
        if (loading) return;
        const params = {};
        if (search) params.search = search;
        if (activeModel) params.model = activeModel;
        if (activeOthers) params.others = "1";
        if (activeProduction) params.production = activeProduction;
        if (dir === "asc") params.sort = "asc";
        setSearchParams(params, { replace: true });
    }, [loading, search, activeModel, activeOthers, activeProduction, dir, setSearchParams]);

    useScrollRow(modelRow, activeModel || (activeOthers ? "__others" : ""), chips.length);
    useScrollRow(productionRow, activeProduction, productions.length);

    // ── Post actions ───────────────────────────────────────────────────────────
    const handleEdit = post => setEditing(post);
    const handleDelete = async post => {
        try {
            await axios.delete("/api/posts", { params: { postId: post.postId } });
            setPosts(list => list.filter(p => p.postId !== post.postId));
        } catch (err) {
            setNotice(err.response?.data?.msg ?? "Couldn't delete the post.");
            setTimeout(() => setNotice(""), 4000);
        }
    };

    // ── Handlers ───────────────────────────────────────────────────────────────
    const selectAllModels = () => { setModel(""); setOthers(false); };
    const selectModel = name => { setModel(name); setOthers(false); };
    const selectOthers = () => { setModel(""); setOthers(true); };

    const handleSearch = e => {
        setSearch(e.target.value);
        if (e.target.value.trim()) selectAllModels();
    };

    // ── Filter + sort (by date added) ──────────────────────────────────────────
    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        let r = posts;

        if (activeProduction) r = r.filter(p => key(p.production ?? "") === key(activeProduction));

        if (q) r = r.filter(p => p.models.some(m => m.toLowerCase().includes(q)));
        else if (activeModel) r = r.filter(p => p.models.some(m => key(m) === key(activeModel)));
        else if (activeOthers) r = r.filter(p => p.models.some(m => !chipKeys.has(key(m))));

        const mul = dir === "asc" ? 1 : -1;
        return [...r].sort((a, b) => (new Date(a.createdAt) - new Date(b.createdAt)) * mul);
    }, [posts, search, activeModel, activeOthers, activeProduction, chipKeys, dir]);

    return (
        <>
            <HeaderWithSearch search={search} onSearchChange={handleSearch} placeholder="Search models…" />

            {/* ══════════════════════════════════ MASTHEAD */}
            <section className={styles["masthead"]}>
                <div className={styles["masthead__inner"]}>

                    <div className={styles["masthead__top"]}>
                        <div className={styles["masthead__top-left"]}>
                            <h1 className={styles["masthead__title"]}>From Twitter</h1>
                        </div>
                        <div className={styles["masthead__top-right"]}>
                            <span className={styles["masthead__count"]}>{loading ? "—" : visible.length}</span>
                            <span className={styles["masthead__count-label"]}>
                                {visible.length === 1 ? "post" : "posts"}
                            </span>
                        </div>
                    </div>

                    <div className={styles["panel"]}>
                        <div className={styles["rows"]}>

                            <div className={styles["row"]}>
                                <span className={styles["lab"]}>Model</span>
                                <div className={styles["pin"]}>
                                    <Chip
                                        label="All"
                                        active={!activeModel && !activeOthers && !search.trim()}
                                        onClick={selectAllModels}
                                    />
                                </div>
                                <div className={styles["scroll"]} ref={modelRow}>
                                    {chips.map(c => (
                                        <Chip
                                            key={c.key}
                                            label={c.name}
                                            active={!!activeModel && key(activeModel) === c.key}
                                            onClick={() => selectModel(c.name)}
                                        />
                                    ))}
                                    {othersCount > 0 && (
                                        <Chip label="Others" active={activeOthers} onClick={selectOthers} />
                                    )}
                                </div>
                            </div>

                            <div className={styles["row"]}>
                                <span className={styles["lab"]}>Production</span>
                                <div className={styles["pin"]}>
                                    <Chip
                                        label="All"
                                        active={!activeProduction}
                                        onClick={() => setProduction("")}
                                    />
                                </div>
                                <div className={styles["scroll"]} ref={productionRow}>
                                    {productions.map(p => (
                                        <Chip
                                            key={p.key}
                                            label={p.name}
                                            active={activeProduction !== "" && key(activeProduction) === p.key}
                                            onClick={() => setProduction(p.name)}
                                        />
                                    ))}
                                </div>
                            </div>

                        </div>

                        <div className={styles["sort"]}>
                            <span className={styles["lab"]}>Sort</span>
                            <div className={styles["arrows"]} role="group" aria-label="Sort by date added">
                                <button
                                    className={styles["arr"]}
                                    onClick={() => setDir("asc")}
                                    aria-pressed={dir === "asc"}
                                    aria-label="Oldest first"
                                    title="Oldest first"
                                >
                                    <svg viewBox="0 0 24 24"><path d="M4 15 12 7l8 8" /></svg>
                                </button>
                                <button
                                    className={styles["arr"]}
                                    onClick={() => setDir("desc")}
                                    aria-pressed={dir === "desc"}
                                    aria-label="Newest first"
                                    title="Newest first"
                                >
                                    <svg viewBox="0 0 24 24"><path d="M4 9l8 8 8-8" /></svg>
                                </button>
                            </div>
                        </div>
                    </div>

                </div>
            </section>

            {/* ══════════════════════════════════ GRID */}
            <main className={styles["posts-main"]}>
                {notice && <p className={styles["posts-main__notice"]}>{notice}</p>}
                {loading && (
                    <div className={styles["posts-main__state"]}>
                        <div className={styles["posts-main__state-ring"]} />
                    </div>
                )}
                {error && (
                    <p className={`${styles["posts-main__state-msg"]} ${styles["posts-main__state-msg--error"]}`}>
                        Failed to load posts.
                    </p>
                )}
                {!loading && !error && visible.length === 0 && (
                    <div className={styles["posts-main__empty"]}>
                        <span className={styles["posts-main__empty-glyph"]}>Ø</span>
                        <p className={styles["posts-main__empty-text"]}>
                            {posts.length === 0 ? "No posts yet." : "No posts match."}
                        </p>
                    </div>
                )}
                {!loading && !error && visible.length > 0 && (
                    <div className={styles["posts-grid"]}>
                        {visible.map((post, i) => (
                            <PostCard key={post.postId} post={post} index={i} onEdit={handleEdit} onDelete={handleDelete} />
                        ))}
                    </div>
                )}
            </main>

            <FooterMinimal />

            {editing && (
                <AddPost
                    key={editing.postId}
                    post={editing}
                    onClose={() => setEditing(null)}
                    onSuccess={() => setReloadKey(k => k + 1)}
                />
            )}
        </>
    );
}
