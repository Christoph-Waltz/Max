import { useState, useEffect, useRef, useCallback } from "react";
import axios from "axios";
import styles from "./css/AddAlbum.module.scss";

// ─── Image slots ──────────────────────────────────────────────────────────────
const IMAGE_SLOTS = [
    {
        key: "cover",
        label: "Cover",
        hint: "Grid thumbnail  ·  3:4",
        ratio: "3 / 4",
    },
    {
        key: "board",
        label: "Board",
        hint: "Album hero shot  ·  wide",
        ratio: "16 / 9",
    },
];

// ─── Base modal shell ─────────────────────────────────────────────────────────
function Base({ children, onClose }) {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        requestAnimationFrame(() => setVisible(true));
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = prev; };
    }, []);

    const handleClose = useCallback(() => {
        setVisible(false);
        setTimeout(onClose, 250);
    }, [onClose]);

    return (
        <div
            className={`${styles.overlay} ${visible ? styles["overlay--vis"] : ""}`}
            onMouseDown={e => { if (e.target === e.currentTarget) handleClose(); }}
        >
            <div
                className={`${styles.shell} ${visible ? styles["shell--vis"] : ""}`}
                onMouseDown={e => e.stopPropagation()}
            >
                {typeof children === "function" ? children({ handleClose }) : children}
            </div>
        </div>
    );
}

// ─── Image upload zone ────────────────────────────────────────────────────────
function UploadZone({ slot, preview, onFile }) {
    const inputRef = useRef(null);
    const [drag, setDrag] = useState(false);

    const accept = useCallback(file => {
        if (!file || !file.type.startsWith("image/")) return;
        onFile(slot.key, file);
    }, [slot.key, onFile]);

    const onDrop = e => {
        e.preventDefault();
        setDrag(false);
        accept(e.dataTransfer.files[0]);
    };

    return (
        <div
            className={`${styles["upload-zone"]} ${drag ? styles["upload-zone--drag"] : ""} ${preview ? styles["upload-zone--filled"] : ""}`}
            style={{ aspectRatio: slot.ratio }}
            onClick={() => inputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
        >
            <input
                ref={inputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={e => accept(e.target.files[0])}
            />

            {preview ? (
                <>
                    <img src={preview} alt={slot.label} className={styles["upload-zone__img"]} />
                    <div className={styles["upload-zone__overlay"]}>
                        <span className={styles["upload-zone__overlay-text"]}>Replace</span>
                    </div>
                </>
            ) : (
                <div className={styles["upload-zone__empty"]}>
                    <svg className={styles["upload-zone__icon"]} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="M21 15l-5-5L5 21" />
                    </svg>
                    <span className={styles["upload-zone__label"]}>{slot.label}</span>
                    <span className={styles["upload-zone__hint"]}>{slot.hint}</span>
                </div>
            )}
        </div>
    );
}

// ─── Success screen ───────────────────────────────────────────────────────────
function SuccessScreen({ name }) {
    return (
        <div className={styles["success"]}>
            <div className={styles["success__circle"]}>
                <svg viewBox="0 0 64 64" fill="none" className={styles["success__svg"]}>
                    <circle
                        cx="32" cy="32" r="28"
                        stroke="var(--text-sage, #9dc9a0)"
                        strokeWidth="1.5"
                        className={styles["success__ring"]}
                    />
                    <path
                        d="M20 32 l9 9 l15 -16"
                        stroke="var(--text-sage, #9dc9a0)"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                        className={styles["success__check"]}
                    />
                </svg>
            </div>
            <p className={styles["success__label"]}>Added</p>
            <p className={styles["success__name"]}>{name}</p>
            <div className={styles["success__bar"]}>
                <div className={styles["success__bar-fill"]} />
            </div>
        </div>
    );
}

// ─── Main modal ───────────────────────────────────────────────────────────────
export default function AddAlbum({ onClose, onSuccess }) {
    const [submitting, setSubmitting] = useState(false);
    const [succeeded, setSucceeded] = useState(false);
    const [error, setError] = useState("");
    const [form, setForm] = useState({ albumId: "", name: "" });
    const [files, setFiles] = useState({ cover: null, board: null });
    const [previews, setPreviews] = useState({ cover: "", board: "" });

    const setField = (key, val) => {
        setForm(f => ({ ...f, [key]: val }));
        setError("");
    };

    const onFile = useCallback((key, file) => {
        setFiles(f => ({ ...f, [key]: file }));
        const url = URL.createObjectURL(file);
        setPreviews(p => ({ ...p, [key]: url }));
    }, []);

    const validate = () => {
        if (!form.albumId.trim()) return "Album id is required.";
        if (!/^[0-9]+$/.test(form.albumId.trim())) return "Album id must be a positive integer.";
        if (!form.name.trim()) return "Name is required.";
        for (const s of IMAGE_SLOTS) {
            if (!files[s.key]) return `${s.label} image is required.`;
        }
        return null;
    };

    const submit = async (handleClose) => {
        const err = validate();
        if (err) { setError(err); return; }

        setSubmitting(true);
        setError("");
        try {
            const albumId = form.albumId.trim();
            const fd = new FormData();
            fd.append("name", form.name.trim());
            Object.entries(files).forEach(([k, f]) => { if (f) fd.append(k, f); });

            const res = await axios.post(`/api/albums/${albumId}`, fd, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            onSuccess?.(res.data);
            setSucceeded(true);
            setTimeout(() => {
                handleClose();
                window.location.reload();
            }, 2200);
        } catch (err) {
            setError(err.response?.data?.msg ?? err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Base onClose={onClose}>
            {({ handleClose }) => (
                <>
                    {succeeded ? (
                        <SuccessScreen name={form.name} />
                    ) : (
                        <>
                            {/* ── Header ── */}
                            <div className={styles.header}>
                                <h2 className={styles["header__title"]}>Add album</h2>
                                <button className={styles["header__close"]} onClick={handleClose} aria-label="Close">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                                    </svg>
                                </button>
                            </div>

                            {/* ── Body ── */}
                            <div className={styles.body}>
                                <div className={styles["fields-row"]}>
                                    <div className={`${styles["field"]} ${styles["field--id"]}`}>
                                        <label className={styles["field__label"]}>Album id</label>
                                        <input
                                            className={styles["field__input"]}
                                            type="text"
                                            inputMode="numeric"
                                            placeholder="e.g. 3"
                                            value={form.albumId}
                                            onChange={e => setField("albumId", e.target.value)}
                                            autoFocus
                                        />
                                    </div>

                                    <div className={styles["field"]}>
                                        <label className={styles["field__label"]}>Name</label>
                                        <input
                                            className={styles["field__input"]}
                                            type="text"
                                            placeholder="e.g. Northern Areas"
                                            value={form.name}
                                            onChange={e => setField("name", e.target.value)}
                                        />
                                    </div>
                                </div>

                                <p className={styles["note"]}>
                                    Files are stored at <code>storage/gallery/album-{form.albumId || "id"}/</code> —
                                    cover shows on the gallery grid, board is the album's hero shot.
                                </p>

                                <div className={styles["upload-grid"]}>
                                    {IMAGE_SLOTS.map(slot => (
                                        <div key={slot.key} className={styles["upload-grid__slot"]}>
                                            <UploadZone
                                                slot={slot}
                                                preview={previews[slot.key]}
                                                onFile={onFile}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* ── Error ── */}
                            {error && (
                                <div className={styles.error}>
                                    <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1a7 7 0 100 14A7 7 0 008 1zm-.75 4h1.5v4.5h-1.5V5zm0 6h1.5v1.5h-1.5V11z" /></svg>
                                    {error}
                                </div>
                            )}

                            {/* ── Footer ── */}
                            <div className={styles.footer}>
                                <span />
                                <button
                                    className={`${styles["footer__submit"]} ${submitting ? styles["footer__submit--loading"] : ""}`}
                                    onClick={() => submit(handleClose)}
                                    disabled={submitting}
                                >
                                    {submitting
                                        ? <><span className={styles["footer__submit-ring"]} /> Adding…</>
                                        : "Add album"
                                    }
                                </button>
                            </div>
                        </>
                    )}
                </>
            )}
        </Base>
    );
}