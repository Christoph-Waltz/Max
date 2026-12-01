import { useState, useEffect, useRef, useCallback } from "react";
import axios from "axios";
import styles from "./css/AddScene.module.scss";
import local from "./css/AddPost.module.scss";

// ─── Constants ────────────────────────────────────────────────────────────────
const STEPS = ["Details", "Cover", "Confirm"];

const LINK_PATTERN = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]{1,15}|i(?:\/web)?)\/status\/\d+/i;

// Splits "A, B" into names, tidies spacing and skips duplicates (case-insensitive)
function addNames(list, text) {
    const next = [...list];
    text.split(",").forEach(raw => {
        const name = raw.trim().replace(/\s+/g, " ");
        if (name && !next.some(n => n.toLowerCase() === name.toLowerCase())) next.push(name);
    });
    return next;
}

// ─── Base modal shell ─────────────────────────────────────────────────────────
function Base({ children, onClose }) {
    const [visible, setVisible] = useState(false);

    useEffect(() => { requestAnimationFrame(() => setVisible(true)); }, []);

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

// ─── Step indicator ───────────────────────────────────────────────────────────
function StepBar({ current }) {
    return (
        <div className={styles["step-bar"]}>
            {STEPS.map((s, i) => (
                <div
                    key={s}
                    className={`${styles["step-bar__item"]}
                        ${i === current ? styles["step-bar__item--active"] : ""}
                        ${i < current ? styles["step-bar__item--done"] : ""}`}
                >
                    <span className={styles["step-bar__dot"]}>
                        {i < current
                            ? <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6l3 3 5-5" /></svg>
                            : i + 1
                        }
                    </span>
                    <span className={styles["step-bar__name"]}>{s}</span>
                    {i < STEPS.length - 1 && <span className={styles["step-bar__line"]} />}
                </div>
            ))}
        </div>
    );
}

// ─── Step 1 — Details ─────────────────────────────────────────────────────────
function StepDetails({ form, setField, cast, modelInput, setModelInput, onAddModel, onRemoveModel }) {
    const [open, setOpen] = useState(false);
    const inputRef = useRef(null);

    useEffect(() => {
        if (open) inputRef.current?.focus();
    }, [open]);

    return (
        <div className={styles["step-details"]}>
            <div className={styles["field"]}>
                <label className={styles["field__label"]}>Post</label>
                <span className={local["post-id"]}>{form.postId || "—"}</span>
            </div>

            <div className={styles["field"]}>
                <label className={styles["field__label"]}>Title</label>
                <input
                    className={styles["field__input"]}
                    type="text"
                    placeholder="Post title"
                    value={form.title}
                    onChange={e => setField("title", e.target.value)}
                />
            </div>

            <div className={styles["field"]}>
                <label className={styles["field__label"]}>Post link</label>
                <input
                    className={styles["field__input"]}
                    type="url"
                    placeholder="Paste the post link"
                    value={form.link}
                    onChange={e => setField("link", e.target.value)}
                    autoComplete="off"
                    autoFocus
                />
            </div>

            <div className={styles["field"]}>
                <label className={styles["field__label"]}>Production</label>
                <input
                    className={styles["field__input"]}
                    type="text"
                    placeholder="Studio or production name"
                    value={form.production}
                    onChange={e => setField("production", e.target.value)}
                />
            </div>

            <div className={styles["field"]}>
                <label className={styles["field__label"]}>Models</label>
                <div className={local["models"]}>
                    {cast.map(name => (
                        <span key={name} className={local["chip"]}>
                            {name}
                            <button type="button" onClick={() => onRemoveModel(name)} aria-label={`Remove ${name}`}>×</button>
                        </span>
                    ))}

                    {open ? (
                        <span className={local["edit"]}>
                            <input
                                ref={inputRef}
                                type="text"
                                placeholder="Name"
                                value={modelInput}
                                onChange={e => setModelInput(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === "Enter") { e.preventDefault(); onAddModel(); }
                                    if (e.key === "Escape") { setModelInput(""); setOpen(false); }
                                }}
                                onBlur={() => { if (!modelInput.trim()) setOpen(false); }}
                                autoComplete="off"
                            />
                        </span>
                    ) : (
                        <button type="button" className={local["ghost"]} onClick={() => setOpen(true)}>
                            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                                <line x1="8" y1="3" x2="8" y2="13" />
                                <line x1="3" y1="8" x2="13" y2="8" />
                            </svg>
                            Add model
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

// ─── Step 2 — Cover ───────────────────────────────────────────────────────────
function StepCover({ coverFile, coverPreview, onCover, nextId }) {
    const coverRef = useRef(null);
    const [coverDrag, setCoverDrag] = useState(false);

    const acceptCover = useCallback(f => {
        if (!f || !f.type.startsWith("image/")) return;
        onCover(f);
    }, [onCover]);

    return (
        <div className={styles["step-media"]}>
            <div className={styles["step-media__section"]}>
                <span className={styles["step-media__section-label"]}>Cover image</span>
                <div
                    className={`${styles["drop-zone"]} ${styles["drop-zone--cover"]} ${coverDrag ? styles["drop-zone--drag"] : ""} ${coverPreview ? styles["drop-zone--filled"] : ""}`}
                    onClick={() => coverRef.current?.click()}
                    onDragOver={e => { e.preventDefault(); setCoverDrag(true); }}
                    onDragLeave={() => setCoverDrag(false)}
                    onDrop={e => { e.preventDefault(); setCoverDrag(false); acceptCover(e.dataTransfer.files[0]); }}
                >
                    <input
                        ref={coverRef}
                        type="file"
                        accept="image/png"
                        style={{ display: "none" }}
                        onChange={e => acceptCover(e.target.files[0])}
                    />

                    {coverPreview ? (
                        <>
                            <img src={coverPreview} alt="Cover preview" className={styles["drop-zone__preview-img"]} />
                            <div className={styles["drop-zone__replace"]}><span>Replace</span></div>
                        </>
                    ) : (
                        <div className={styles["drop-zone__empty"]}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="3" width="18" height="18" rx="2" />
                                <circle cx="8.5" cy="8.5" r="1.5" />
                                <path d="M21 15l-5-5L5 21" />
                            </svg>
                            <span className={styles["drop-zone__empty-label"]}>Drop cover image</span>
                            <span className={styles["drop-zone__empty-hint"]}>PNG · 16 / 9</span>
                        </div>
                    )}
                </div>
                {coverFile && (
                    <p className={styles["step-media__filename"]}>
                        <svg viewBox="0 0 16 16" fill="currentColor"><path d="M13.5 6H9V1.5a.5.5 0 00-.5-.5h-5A1 1 0 002.5 2v12a1 1 0 001 1h9a1 1 0 001-1V6.5a.5.5 0 00-.5-.5z" /></svg>
                        {coverFile.name} → <strong>{nextId ? `${nextId}.png` : "cover.png"}</strong>
                    </p>
                )}
            </div>

            <p className={styles["step-media__note"]}>
                Cover is stored at <code>storage/posts/{nextId ?? "{postId}"}.png</code>.
            </p>
        </div>
    );
}

// ─── Step 3 — Confirm ─────────────────────────────────────────────────────────
function StepConfirm({ form, cast, coverPreview, nextId }) {
    return (
        <div className={styles["step-confirm"]}>
            <div className={styles["step-confirm__hero"]}>
                {coverPreview && (
                    <img src={coverPreview} alt="Cover" className={styles["step-confirm__cover"]} />
                )}
                <div className={styles["step-confirm__identity"]}>
                    <span className={styles["step-confirm__scene-id"]}>Post #{nextId}</span>
                    <h3 className={styles["step-confirm__title"]}>{form.title}</h3>
                    <span className={styles["step-confirm__production"]}>{form.production}</span>
                </div>
            </div>

            <div className={styles["step-confirm__attrs"]}>
                <div className={styles["step-confirm__attr"]}>
                    <span className={styles["step-confirm__attr-key"]}>Models</span>
                    <span className={styles["step-confirm__attr-val"]}>{cast.join(", ")}</span>
                </div>
                <div className={styles["step-confirm__attr"]}>
                    <span className={styles["step-confirm__attr-key"]}>Link</span>
                    <span className={styles["step-confirm__attr-val"]}>{form.link}</span>
                </div>
            </div>
        </div>
    );
}

// ─── Main modal ───────────────────────────────────────────────────────────────
export default function AddPost({ onClose, onSuccess, post }) {
    const editing = Boolean(post);
    const [step, setStep] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [created, setCreated] = useState(null);
    const [error, setError] = useState("");


    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prev;
        };
    }, []);

    const [form, setFormState] = useState({ postId: post?.postId ?? "", link: post?.link ?? "", title: post?.title ?? "", production: post?.production ?? "" });
    const nextId = form.postId;
    const [cast, setCast] = useState(post?.models ?? []);
    const [modelInput, setModelInput] = useState("");
    const [coverFile, setCoverFile] = useState(null);
    const [coverPreview, setCoverPreview] = useState(post?.cover ?? "");

    const setField = useCallback((key, val) => {
        setFormState(f => ({ ...f, [key]: val }));
        setError("");
    }, []);

    const onAddModel = useCallback(() => {
        setCast(c => addNames(c, modelInput));
        setModelInput("");
        setError("");
    }, [modelInput]);

    const onRemoveModel = useCallback(name => setCast(c => c.filter(n => n !== name)), []);
    const onCover = useCallback(f => { setCoverFile(f); setCoverPreview(URL.createObjectURL(f)); }, []);

    // The number the next post will get. The server assigns it; this is only shown.
    // If the server doesn't know "?next" (older routes file), work it out from the post list.
    useEffect(() => {
        if (editing) return;
        axios.get("/api/posts?next")
            .then(r => {
                const d = r.data;
                const n = typeof d?.next === "number"
                    ? d.next
                    : Array.isArray(d) ? d.reduce((m, p) => Math.max(m, Number(p.postId) || 0), 0) + 1 : null;
                if (n) setFormState(f => ({ ...f, postId: String(n) }));
            })
            .catch(() => {});
    }, [editing]);

    const next = currentStep => {
        setError("");

        if (currentStep === 0) {
            if (!form.link.trim()) { setError("Post link is required."); return; }
            if (!LINK_PATTERN.test(form.link.trim())) { setError("Enter a valid x.com or twitter.com post link."); return; }
            if (!form.title.trim()) { setError("Title is required."); return; }
            if (!form.production.trim()) { setError("Production is required."); return; }

            // a name typed but not yet added still counts
            const list = addNames(cast, modelInput);
            if (list.length === 0) { setError("Add at least one model."); return; }
            setCast(list);
            setModelInput("");
        }

        if (currentStep === 1) {
            if (!coverFile && !coverPreview) { setError("Cover image is required."); return; }
        }

        setStep(currentStep + 1);
    };

    const back = () => { setError(""); setStep(s => s - 1); };

    const submit = async handleClose => {
        setSubmitting(true);
        setError("");
        try {
            const fd = new FormData();
            fd.append("link", form.link.trim());
            fd.append("title", form.title.trim());
            fd.append("production", form.production.trim());
            cast.forEach(name => fd.append("models[]", name));
            if (coverFile) fd.append("cover", coverFile);

            const config = { headers: { "Content-Type": "multipart/form-data" } };
            const res = editing
                ? await axios.patch("/api/posts", fd, { ...config, params: { postId: post.postId } })
                : await axios.post("/api/posts", fd, config);
            setCreated(res.data);
            onSuccess?.(res.data);
            setTimeout(handleClose, 2200);
        } catch (err) {
            setError(err.response?.data?.msg ?? err.message);
            setStep(0);
        } finally {
            setSubmitting(false);
        }
    };

    const stepContent = () => {
        if (step === 0) return (
            <StepDetails
                form={form}
                setField={setField}
                cast={cast}
                modelInput={modelInput}
                setModelInput={setModelInput}
                onAddModel={onAddModel}
                onRemoveModel={onRemoveModel}
            />
        );
        if (step === 1) return <StepCover coverFile={coverFile} coverPreview={coverPreview} onCover={onCover} nextId={nextId} />;
        if (step === 2) return <StepConfirm form={form} cast={cast} coverPreview={coverPreview} nextId={nextId} />;
    };

    return (
        <Base onClose={onClose}>
            {({ handleClose }) => (<>

                {created ? (
                    <div className={styles["success"]}>
                        <div className={styles["success__ring"]}>
                            <svg viewBox="0 0 52 52" fill="none">
                                <circle cx="26" cy="26" r="24" stroke="currentColor" strokeWidth="1.5"
                                    className={styles["success__ring-circle"]} />
                                <path d="M14 26l9 9 15-15" stroke="currentColor" strokeWidth="2"
                                    strokeLinecap="round" strokeLinejoin="round"
                                    className={styles["success__ring-check"]} />
                            </svg>
                        </div>
                        <h3 className={styles["success__title"]}>Post #{created.postId}</h3>
                        <p className={styles["success__sub"]}>{created.title}</p>
                        <p className={styles["success__note"]}>{editing ? "Changes saved" : "Added to collection"}</p>
                    </div>
                ) : (<>

                    <div className={styles.header}>
                        <h2 className={styles["header__title"]}>{editing ? "Edit post" : "Add post"}</h2>
                        <button className={styles["header__close"]} onClick={handleClose} aria-label="Close">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                        </button>
                    </div>

                    <StepBar current={step} />

                    <div className={styles["summary-bar"]}>
                        <span className={styles["summary-bar__id"]}>{nextId ? `#${nextId}` : "—"}</span>
                        <span className={styles["summary-bar__sep"]}>·</span>
                        <span className={styles["summary-bar__title"]}>{form.title || ""}</span>
                        <span className={styles["summary-bar__cast"]}>{cast.length} model{cast.length !== 1 ? "s" : ""}</span>
                    </div>

                    <div className={styles.body}>{stepContent()}</div>

                    {error && (
                        <div className={styles.error}>
                            <svg viewBox="0 0 16 16" fill="currentColor">
                                <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm-.75 4h1.5v4.5h-1.5V5zm0 6h1.5v1.5h-1.5V11z" />
                            </svg>
                            {error}
                        </div>
                    )}

                    <div className={styles.footer}>
                        {step > 0
                            ? <button className={styles["footer__back"]} onClick={back}>← Back</button>
                            : <span />
                        }
                        {step < STEPS.length - 1
                            ? <button className={styles["footer__next"]} onClick={() => next(step)}>
                                Continue <span>→</span>
                            </button>
                            : <button
                                className={`${styles["footer__submit"]} ${submitting ? styles["footer__submit--loading"] : ""}`}
                                onClick={() => submit(handleClose)}
                                disabled={submitting}
                            >
                                {submitting
                                    ? <><span className={styles["footer__submit-ring"]} /> {editing ? "Saving…" : "Adding…"}</>
                                    : (editing ? "Save changes" : "Add post")
                                }
                            </button>
                        }
                    </div>

                </>)}
            </>)}
        </Base>
    );
}
