import { useState, useEffect } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { HeaderWithSearch } from "../components/Header";
import { FooterMinimal } from "../components/Footer";
import AddAlbum from "../modals/AddAlbum";
import favicon from "../assets/favicon.png";
import styles from "./css/Gallery.module.scss";

// ─── Album card ─────────────────────────────────────────────────────────────
function AlbumCard({ album, index = 0 }) {
    return (
        <Link
            className={styles["ac"]}
            to={`/gallery/album-${album.albumId}`}
            style={{ "--i": index }}
        >
            <div className={styles["ac__thumb"]}>
                <img src={album.cover} alt={album.name} loading="lazy" />
                <div className={styles["ac__thumb-veil"]} />
            </div>

            <div className={styles["ac__meta"]}>
                <h3 className={styles["ac__meta-title"]}>{album.name}</h3>
                <span className={styles["ac__meta-count"]}>
                    {album.count} {album.count === 1 ? "photo" : "photos"}
                </span>
            </div>
        </Link>
    );
}

// ─── Page ───────────────────────────────────────────────────────────────────
export default function GalleryPage() {
    const [albums, setAlbums] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showAdd, setShowAdd] = useState(false);
    const [search, setSearch] = useState("");

    // ── Title work ─────────────────────────────────────────────────────────
    useEffect(() => {
        let link = document.querySelector("link[rel='icon']");
        link.href = favicon;
        document.title = "Max — Gallery";
    }, []);

    // ── Fetch ──────────────────────────────────────────────────────────────
    useEffect(() => {
        const controller = new AbortController();
        axios
            .get("/api/albums", { signal: controller.signal })
            .then(res => { setAlbums(res.data); setLoading(false); })
            .catch(err => { if (!axios.isCancel(err)) { setError(err.message); setLoading(false); } });
        return () => controller.abort();
    }, []);

    const visibleAlbums = albums.filter(a =>
        a.name.toLowerCase().includes(search.trim().toLowerCase())
    );

    return (
        <>
            <HeaderWithSearch search={search} onSearchChange={e => setSearch(e.target.value)} />

            {/* ══════════════════════════════════ MASTHEAD */}
            <section className={styles["masthead"]}>
                <div className={styles["masthead__inner"]}>
                    <p className={styles["masthead__intro"]}>
                        Explore the catalogue
                    </p>

                    <div className={styles["masthead__row-stats"]}>
                        <span className={styles["masthead__row-count"]}>
                            {loading ? "—" : albums.length}
                        </span>
                        <span className={styles["masthead__row-label"]}>
                            {albums.length === 1 ? "album" : "albums"}
                        </span>
                    </div>
                </div>
            </section>

            {/* ══════════════════════════════════ GRID */}
            <main className={styles["gallery-main"]}>
                {loading && (
                    <div className={styles["gallery-main__state"]}>
                        <div className={styles["gallery-main__state-ring"]} />
                    </div>
                )}
                {error && (
                    <p className={`${styles["gallery-main__state-msg"]} ${styles["gallery-main__state-msg--error"]}`}>
                        Failed to load albums.
                    </p>
                )}
                {!loading && !error && albums.length === 0 && (
                    <div className={styles["gallery-main__empty"]}>
                        <span className={styles["gallery-main__empty-glyph"]}>Ø</span>
                        <p className={styles["gallery-main__empty-text"]}>No albums yet.</p>
                    </div>
                )}
                {!loading && !error && albums.length > 0 && visibleAlbums.length === 0 && (
                    <div className={styles["gallery-main__empty"]}>
                        <span className={styles["gallery-main__empty-glyph"]}>Ø</span>
                        <p className={styles["gallery-main__empty-text"]}>No albums match "{search}".</p>
                    </div>
                )}
                {!loading && !error && visibleAlbums.length > 0 && (
                    <div className={styles["gallery-grid"]}>
                        {visibleAlbums.map((album, i) => (
                            <AlbumCard key={album.albumId} album={album} index={i} />
                        ))}
                    </div>
                )}
            </main>

            <FooterMinimal />

            {showAdd && (
                <AddAlbum
                    onClose={() => setShowAdd(false)}
                    onSuccess={newAlbum => setAlbums(prev => [newAlbum, ...prev])}
                />
            )}
        </>
    );
}