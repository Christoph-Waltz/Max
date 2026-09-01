import { useState, useEffect, useMemo } from "react";
import axios from "axios";
import { useParams, Link } from "react-router-dom";
import { HeaderPlain } from "../components/Header";
import { FooterMinimal } from "../components/Footer";
import styles from "./css/Album.module.scss";

const ROW_GAP = 8; // px — must match .justified__row's CSS gap exactly, since
// the row-height math below assumes this many px are
// consumed by gaps, not by image content.

export default function Album() {
    const { albumSlug } = useParams();
    const match = /^album-(\d+)$/.exec(albumSlug ?? "");
    const albumId = match?.[1] ?? null;

    const [album, setAlbum] = useState(null);
    const [loading, setLoading] = useState(!!albumId);
    const [error, setError] = useState(albumId ? null : "Album not found");
    const [thumbsReady, setThumbsReady] = useState(false);
    const [loadedCount, setLoadedCount] = useState(0);
    const [aspectRatios, setAspectRatios] = useState({});
    const [galleryEl, setGalleryEl] = useState(null); // callback ref
    const [containerWidth, setContainerWidth] = useState(0);

    // ── Fetch ──────────────────────────────────────────────────────────────
    useEffect(() => {
        if (!albumId) return; // malformed slug (e.g. "/gallery/whatever") — nothing to fetch

        const controller = new AbortController();
        axios
            .get(`/api/albums/${albumId}`, { signal: controller.signal })
            .then(res => { setAlbum(res.data); setLoading(false); })
            .catch(err => {
                if (axios.isCancel(err)) return;
                setError(err.response?.status === 404 ? "Album not found" : err.message);
                setLoading(false);
            });
        return () => controller.abort();
    }, [albumId]);

    useEffect(() => {
        if (album) document.title = `Max — ${album.name}`;
    }, [album]);

    const images = album?.images ?? [];

    // ── Preload every thumbnail, capturing its real aspect ratio ─────────────
    // First-time views also pay the thumbnail-generation cost per image
    // (see /thumb route), so this can take a moment — better than the grid
    // popping/reflowing tile by tile as each one straggles in. The captured
    // ratio drives exact justified-row math below — no cropping needed.
    useEffect(() => {
        if (!album) return;

        if (images.length === 0) { setThumbsReady(true); return; }

        let cancelled = false;
        setThumbsReady(false);
        setLoadedCount(0);
        setAspectRatios({});

        let done = 0;
        const ratios = {};
        images.forEach(img => {
            const preload = new Image();
            const bump = () => {
                if (cancelled) return;
                done += 1;
                setLoadedCount(done);
                if (done === images.length) {
                    setAspectRatios({ ...ratios });
                    setThumbsReady(true);
                }
            };
            preload.onload = () => {
                ratios[img.id] = preload.naturalWidth / preload.naturalHeight || 1;
                bump();
            };
            preload.onerror = () => {
                ratios[img.id] = 1; // fallback square so one broken file can't break row math
                bump();
            };
            preload.src = img.thumb;
        });

        return () => { cancelled = true; };
    }, [album]);

    // ── Track the grid's live width so rows can be filled exactly ────────────
    useEffect(() => {
        if (!galleryEl) return;
        const update = () => setContainerWidth(galleryEl.clientWidth);
        update();
        const ro = new ResizeObserver(update);
        ro.observe(galleryEl);
        return () => ro.disconnect();
    }, [galleryEl]);

    // ── Justified-row layout ──────────────────────────────────────────────
    // Classic Flickr/Google-Photos algorithm: greedily add images to a row
    // (at a nominal target height) until it would overflow the container
    // width, then solve for the exact row height that makes the row's real
    // total width (sum of ratio × height, plus gaps) land exactly on the
    // container width. Every image in a row shares that one height; its
    // width is derived purely from its own ratio — no cropping involved.
    const rows = useMemo(() => {
        if (!containerWidth || images.length === 0) return [];

        const targetHeight = 480;
        const result = [];
        let current = [];
        let ratioSum = 0;

        images.forEach(img => {
            const ratio = aspectRatios[img.id] ?? 1;
            current.push({ img, ratio });
            ratioSum += ratio;

            const widthAtTarget = ratioSum * targetHeight + ROW_GAP * (current.length - 1);
            if (widthAtTarget >= containerWidth) {
                const height = (containerWidth - ROW_GAP * (current.length - 1)) / ratioSum;
                result.push({
                    height,
                    items: current.map(c => ({ img: c.img, width: c.ratio * height })),
                });
                current = [];
                ratioSum = 0;
            }
        });

        if (current.length) {
            // Last, partial row — left at natural target height rather than
            // stretched to fill (stretching a near-empty row looks worse).
            result.push({
                height: targetHeight,
                items: current.map(c => ({ img: c.img, width: c.ratio * targetHeight })),
            });
        }

        return result;
    }, [images, aspectRatios, containerWidth]);

    const indexById = useMemo(
        () => Object.fromEntries(images.map((img, i) => [img.id, i])),
        [images]
    );

    // ── States ─────────────────────────────────────────────────────────────
    if (loading || (!error && !thumbsReady)) {
        return (
            <>
                <HeaderPlain />
                <div className={styles["state"]}>
                    <div className={styles["state__ring"]} />
                    {!loading && images.length > 0 && (
                        <p className={styles["state__progress"]}>
                            Loading photos… {loadedCount} / {images.length}
                        </p>
                    )}
                </div>
            </>
        );
    }

    if (error) {
        return (
            <>
                <HeaderPlain />
                <div className={`${styles["state"]} ${styles["state--err"]}`}>
                    <p>{error}</p>
                    <Link to="/gallery" className={styles["state__back"]}>← Back to gallery</Link>
                </div>
            </>
        );
    }

    return (
        <>
            <HeaderPlain />

            {/* ══════════════════════════════════ HERO (board — no text, image says it all) */}
            <img className={styles["hero"]} src={album.board} alt={album.name} />

            {/* ══════════════════════════════════ JUSTIFIED ROWS */}
            <main className={styles["gallery"]}>
                {images.length === 0 ? (
                    <div className={styles["gallery__empty"]}>
                        <span className={styles["gallery__empty-glyph"]}>Ø</span>
                        <p className={styles["gallery__empty-text"]}>No photos in this album yet.</p>
                    </div>
                ) : (
                    <div className={styles["justified"]} ref={setGalleryEl}>
                        {rows.map((row, ri) => (
                            <div key={ri} className={styles["justified__row"]} style={{ height: row.height }}>
                                {row.items.map(({ img, width }) => (
                                    <a
                                        key={img.id}
                                        className={styles["justified__item"]}
                                        style={{ width, height: row.height, "--i": indexById[img.id] % 20 }}
                                        href={img.path}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        <img src={img.thumb} alt="" loading="lazy" />
                                    </a>
                                ))}
                            </div>
                        ))}
                    </div>
                )}
            </main>

            <FooterMinimal />
        </>
    );
}