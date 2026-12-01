import { useState, useEffect, useRef, useCallback } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import { useEditor, EditorContent, useEditorState } from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import Heading from "@tiptap/extension-heading";
import Bold from "@tiptap/extension-bold";
import Italic from "@tiptap/extension-italic";
import HorizontalRule from "@tiptap/extension-horizontal-rule";
import { UndoRedo, Dropcursor, Gapcursor, CharacterCount, Placeholder } from "@tiptap/extensions";
import { HeaderPlain } from "../components/Header";
import { Speech } from "../components/novel/speech";
import { Media } from "../components/novel/media";
import favicon from "../assets/favicon.png";
import styles from "./css/Novel.module.scss";

// One A4 page minus its 25.4mm margins, in CSS pixels. Only used for the "≈ pages" estimate.
const PAGE_CONTENT_PX = ((297 - 2 * 25.4) * 96) / 25.4;

const PALETTE = ["#e0a96d", "#7fb2e5", "#d98ca8", "#9dc9a0", "#b79be0", "#e0d27f", "#7fd3d3", "#e08a7f"];
const SAVE_LABEL = { saved: "Saved", dirty: "Unsaved changes", saving: "Saving…", error: "Couldn't save, retrying" };

// A chapter is named after its first heading
const titleOf = doc => {
    const heading = doc?.content?.find(n => n.type === "heading");
    return heading?.content?.map(c => c.text ?? "").join("").trim() || "Untitled";
};

const safeCharacter = c => /^[a-z0-9]{1,12}$/i.test(c.id) && /^#[0-9a-f]{6}$/i.test(c.color);

// ─── Editor for one chapter (remounted per chapter, so undo never crosses chapters) ──
function ChapterEditor({ chapter, characters, registerFlush, onSaved }) {
    const [saveState, setSaveState] = useState("saved");
    const [uploading, setUploading] = useState(false);
    const [notice, setNotice] = useState("");
    const [pages, setPages] = useState(1);

    const dirty = useRef(false);
    const timer = useRef(null);
    const saveRef = useRef(null);
    const uploadRef = useRef(null);
    const charsRef = useRef(characters);
    const fileInput = useRef(null);

    useEffect(() => { charsRef.current = characters; }, [characters]);

    const scheduleSave = useCallback(ms => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => saveRef.current?.(), ms);
    }, []);

    const editor = useEditor({
        extensions: [
            Document, Paragraph, Text, Bold, Italic, HorizontalRule,
            Heading.configure({ levels: [1] }),
            Dropcursor, Gapcursor, UndoRedo, CharacterCount,
            Placeholder.configure({ placeholder: "Start writing…" }),
            Speech.configure({ characterIds: () => charsRef.current.map(c => c.id) }),
            Media,
        ],
        content: chapter.content,
        autofocus: "end",
        editorProps: {
            attributes: { class: styles["prose"], spellcheck: "true" },
            handleDrop: (view, event) => {
                const files = event.dataTransfer?.files;
                if (!files?.length) return false;
                event.preventDefault();
                uploadRef.current?.(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
                return true;
            },
            handlePaste: (view, event) => {
                const files = event.clipboardData?.files;
                if (!files?.length) return false;
                event.preventDefault();
                uploadRef.current?.(files);
                return true;
            },
        },
        onUpdate: () => {
            dirty.current = true;
            setSaveState("dirty");
            scheduleSave(1500);
        },
    });

    // ── Autosave ──────────────────────────────────────────────────────────────
    const save = useCallback(async () => {
        if (!editor || !dirty.current) return;
        clearTimeout(timer.current);
        dirty.current = false;
        setSaveState("saving");
        const doc = editor.getJSON();
        try {
            const { data } = await axios.patch(`/api/novel/chapters/${chapter._id}`, {
                content: doc,
                title: titleOf(doc),
                wordCount: editor.storage.characterCount.words(),
            });
            onSaved(data);
            setSaveState(dirty.current ? "dirty" : "saved");
        } catch {
            dirty.current = true;
            setSaveState("error");
            scheduleSave(5000);
        }
    }, [editor, chapter._id, onSaved, scheduleSave]);

    useEffect(() => { saveRef.current = save; }, [save]);

    useEffect(() => {
        registerFlush(save);
        return () => registerFlush(null);
    }, [save, registerFlush]);

    // Warn before closing the tab with unsaved changes
    useEffect(() => {
        const onUnload = e => {
            if (dirty.current) { e.preventDefault(); e.returnValue = ""; }
        };
        window.addEventListener("beforeunload", onUnload);
        return () => window.removeEventListener("beforeunload", onUnload);
    }, []);

    // ── Media upload (button, drag-and-drop, paste) ───────────────────────────
    const upload = useCallback(async (fileList, pos) => {
        const files = [...fileList].filter(f => /^(image|video)\//.test(f.type));
        if (!files.length) return;
        setUploading(true);
        setNotice("");
        try {
            let at = pos;
            for (const file of files) {
                const fd = new FormData();
                fd.append("file", file);
                const { data } = await axios.post("/api/novel/media", fd);
                const node = { type: "media", attrs: { src: data.src, kind: data.kind } };
                const chain = editor.chain().focus();
                (at != null ? chain.insertContentAt(at, node) : chain.insertContent(node)).run();
                at = undefined;
            }
        } catch (err) {
            setNotice(err.response?.data?.msg ?? "Upload failed");
        } finally {
            setUploading(false);
        }
    }, [editor]);

    useEffect(() => { uploadRef.current = upload; }, [upload]);

    // ── Rough page count: sheet height / one A4 page of text ──────────────────
    useEffect(() => {
        if (!editor || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(([entry]) => {
            setPages(Math.max(1, Math.ceil(entry.contentRect.height / PAGE_CONTENT_PX)));
        });
        ro.observe(editor.view.dom);
        return () => ro.disconnect();
    }, [editor]);

    // ── Toolbar state ─────────────────────────────────────────────────────────
    const tb = useEditorState({
        editor,
        selector: ({ editor: e }) => e ? {
            heading: e.isActive("heading"),
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            speakers: Object.fromEntries(charsRef.current.map(c => [c.id, e.isActive("speech", { character: c.id })])),
            speaking: e.isActive("speech"),
            canUndo: e.can().undo(),
            canRedo: e.can().redo(),
            words: e.storage.characterCount.words(),
        } : null,
    });

    if (!editor) return null;

    const keep = e => e.preventDefault(); // buttons must not steal the editor's selection
    const run = fn => () => fn(editor.chain().focus()).run();

    const speakerCss = characters
        .filter(safeCharacter)
        .map(c => `[data-novel-sheet] [data-speaker="${c.id}"]{color:${c.color}}`)
        .join("");

    return (
        <div className={styles["editor"]}>
            <style>{speakerCss}</style>

            <div className={styles["toolbar"]}>
                <div className={styles["toolbar__group"]}>
                    <button className={`${styles["tool"]} ${tb?.heading ? styles["tool--on"] : ""}`} onMouseDown={keep}
                        onClick={run(c => c.toggleHeading({ level: 1 }))} title="Heading">Heading</button>
                    <button className={`${styles["tool"]} ${tb?.bold ? styles["tool--on"] : ""}`} onMouseDown={keep}
                        onClick={run(c => c.toggleBold())} title="Bold (Ctrl+B)"><b>B</b></button>
                    <button className={`${styles["tool"]} ${tb?.italic ? styles["tool--on"] : ""}`} onMouseDown={keep}
                        onClick={run(c => c.toggleItalic())} title="Italic (Ctrl+I)"><i>I</i></button>
                    <button className={styles["tool"]} onMouseDown={keep}
                        onClick={run(c => c.setHorizontalRule())} title="Scene break">* * *</button>
                </div>

                <div className={styles["toolbar__group"]}>
                    {characters.map((c, i) => (
                        <button
                            key={c.id}
                            className={`${styles["tool"]} ${styles["tool--speaker"]} ${tb?.speakers?.[c.id] ? styles["tool--on"] : ""}`}
                            onMouseDown={keep}
                            onClick={run(ch => ch.toggleSpeech(c.id))}
                            title={i < 9 ? `${c.name} (Alt+${i + 1})` : c.name}
                        >
                            <span className={styles["dot"]} style={{ background: c.color }} />
                            {c.name}
                        </button>
                    ))}
                    {tb?.speaking && (
                        <button className={styles["tool"]} onMouseDown={keep} onClick={run(c => c.clearSpeech())} title="Back to narration">
                            Narration
                        </button>
                    )}
                </div>

                <div className={styles["toolbar__group"]}>
                    <button className={styles["tool"]} onMouseDown={keep} onClick={() => fileInput.current?.click()} disabled={uploading}>
                        {uploading ? "Uploading…" : "Media"}
                    </button>
                    <input
                        ref={fileInput}
                        type="file"
                        accept="image/*,video/mp4,video/webm"
                        multiple
                        hidden
                        onChange={e => { upload(e.target.files); e.target.value = ""; }}
                    />
                    <button className={styles["tool"]} onMouseDown={keep} onClick={run(c => c.undo())} disabled={!tb?.canUndo} title="Undo">Undo</button>
                    <button className={styles["tool"]} onMouseDown={keep} onClick={run(c => c.redo())} disabled={!tb?.canRedo} title="Redo">Redo</button>
                </div>
            </div>

            <div className={styles["stage"]}>
                <div className={styles["sheet"]} data-novel-sheet>
                    <EditorContent editor={editor} />
                </div>
            </div>

            <div className={styles["status"]}>
                <span>{tb?.words ?? 0} words</span>
                <span className={styles["status__sep"]}>·</span>
                <span>≈ {pages} {pages === 1 ? "page" : "pages"}</span>
                {notice && <span className={styles["status__notice"]}>{notice}</span>}
                <span className={`${styles["status__save"]} ${saveState === "error" ? styles["status__save--error"] : ""}`}>
                    {SAVE_LABEL[saveState]}
                </span>
            </div>
        </div>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function NovelPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [novel, setNovel] = useState(null);
    const [chapters, setChapters] = useState([]);
    const [characters, setCharacters] = useState([]);
    const [chapter, setChapter] = useState(null);
    const [error, setError] = useState(null);

    const flushRef = useRef(null);
    const charTimer = useRef(null);

    const activeId = searchParams.get("chapter") ?? chapters[0]?._id ?? null;
    const ready = chapter && chapter._id === activeId;

    // ── Title work ─────────────────────────────────────────────────────────────
    useEffect(() => {
        let link = document.querySelector("link[rel='icon']");
        link.href = favicon;
        document.title = "Max — Novel";
    }, []);

    // ── Load the novel + chapter list ──────────────────────────────────────────
    useEffect(() => {
        const controller = new AbortController();
        axios.get("/api/novel", { signal: controller.signal })
            .then(res => {
                setNovel(res.data.novel);
                setCharacters(res.data.novel.characters);
                setChapters(res.data.chapters);
            })
            .catch(err => { if (!axios.isCancel(err)) setError(err.message); });
        return () => controller.abort();
    }, []);

    // ── Load the open chapter ──────────────────────────────────────────────────
    useEffect(() => {
        if (!activeId) return;
        const controller = new AbortController();
        axios.get(`/api/novel/chapters/${activeId}`, { signal: controller.signal })
            .then(res => setChapter(res.data))
            .catch(err => { if (!axios.isCancel(err)) setError(err.message); });
        return () => controller.abort();
    }, [activeId]);

    const registerFlush = useCallback(fn => { flushRef.current = fn; }, []);

    const onSaved = useCallback(patch => {
        setChapters(list => list.map(c => c._id === patch._id ? { ...c, ...patch } : c));
    }, []);

    // ── Chapters ───────────────────────────────────────────────────────────────
    const selectChapter = async id => {
        if (id === activeId) return;
        await flushRef.current?.();
        setSearchParams({ chapter: id });
    };

    const addChapter = async () => {
        await flushRef.current?.();
        try {
            const { data } = await axios.post("/api/novel/chapters");
            setChapters(list => [...list, { _id: data._id, title: data.title, order: data.order, wordCount: 0 }]);
            setSearchParams({ chapter: data._id });
        } catch (err) {
            setError(err.message);
        }
    };

    // ── Characters (saved shortly after each change) ───────────────────────────
    const updateCharacters = next => {
        setCharacters(next);
        clearTimeout(charTimer.current);
        if (next.some(c => !c.name.trim())) return;
        charTimer.current = setTimeout(() => axios.patch("/api/novel", { characters: next }).catch(() => { }), 600);
    };

    const editCharacter = (id, patch) => updateCharacters(characters.map(c => c.id === id ? { ...c, ...patch } : c));

    const addCharacter = () => {
        if (characters.length >= 12) return;
        const n = characters.reduce((m, c) => Math.max(m, Number(c.id.replace(/\D/g, "")) || 0), 0) + 1;
        updateCharacters([...characters, { id: `c${n}`, name: `Character ${n}`, color: PALETTE[characters.length % PALETTE.length] }]);
    };

    return (
        <>
            <HeaderPlain />

            <div className={styles["page"]}>

                {/* ══════════════════════════════════ SIDEBAR */}
                <aside className={styles["side"]}>
                    <h1 className={styles["side__title"]}>{novel?.title ?? "Novel"}</h1>

                    <section className={styles["side__section"]}>
                        <div className={styles["side__head"]}>
                            <span>Chapters</span>
                            <button onClick={addChapter} aria-label="New chapter" title="New chapter">+</button>
                        </div>
                        <ul className={styles["chapters"]}>
                            {chapters.map((c, i) => (
                                <li key={c._id}>
                                    <button
                                        className={`${styles["chapters__item"]} ${c._id === activeId ? styles["chapters__item--active"] : ""}`}
                                        onClick={() => selectChapter(c._id)}
                                    >
                                        <span className={styles["chapters__item-num"]}>{String(i + 1).padStart(2, "0")}</span>
                                        <span className={styles["chapters__item-title"]}>{c.title}</span>
                                        <span className={styles["chapters__item-words"]}>{c.wordCount}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section className={styles["side__section"]}>
                        <div className={styles["side__head"]}>
                            <span>Characters</span>
                            <button onClick={addCharacter} aria-label="Add character" title="Add character">+</button>
                        </div>
                        <ul className={styles["cast"]}>
                            {characters.map((c, i) => (
                                <li key={c.id} className={styles["cast__row"]}>
                                    <input
                                        className={styles["cast__color"]}
                                        type="color"
                                        value={c.color}
                                        onChange={e => editCharacter(c.id, { color: e.target.value })}
                                        aria-label={`${c.name} colour`}
                                    />
                                    <input
                                        className={styles["cast__name"]}
                                        type="text"
                                        value={c.name}
                                        maxLength={40}
                                        onChange={e => editCharacter(c.id, { name: e.target.value })}
                                        aria-label="Character name"
                                    />
                                    {i < 9 && <kbd className={styles["cast__key"]}>Alt {i + 1}</kbd>}
                                </li>
                            ))}
                        </ul>
                    </section>
                </aside>

                {/* ══════════════════════════════════ EDITOR */}
                <main className={styles["main"]}>
                    {error && <p className={styles["main__state"]}>{error}</p>}
                    {!error && !ready && (
                        <div className={styles["main__state"]}>
                            <div className={styles["main__ring"]} />
                        </div>
                    )}
                    {!error && ready && (
                        <ChapterEditor
                            key={chapter._id}
                            chapter={chapter}
                            characters={characters}
                            registerFlush={registerFlush}
                            onSaved={onSaved}
                        />
                    )}
                </main>

            </div>
        </>
    );
}
