import { useRef, useState } from "react";
import { Node, mergeAttributes, ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import styles from "./css/Media.module.scss";

// width = percentage of the text column. Two items of 50% (or three of 33%) share a row.
const PRESETS = [[30, "S"], [50, "M"], [75, "L"], [100, "Full"]];
const MIN_WIDTH = 10;

// Files are stored as /storage/..., the dev proxy and the server both serve them under /api
const mediaUrl = src => (src?.startsWith("/storage") ? `/api${src}` : src);

function MediaView({ node, updateAttributes, deleteNode, selected }) {
    const { src, kind, width, caption } = node.attrs;
    const [live, setLive] = useState(null);
    const box = useRef(null);
    const latest = useRef(width);
    const shown = live ?? width;

    // Drag the corner handle to resize. The width is saved once, when you let go (one undo step).
    const startResize = e => {
        e.preventDefault();
        e.stopPropagation();
        const handle = e.currentTarget;
        handle.setPointerCapture?.(e.pointerId);

        const item = box.current.parentElement;
        const prose = item.closest(".ProseMirror");
        const total = prose.clientWidth || 1;
        const scale = prose.getBoundingClientRect().width / total || 1; // the page may be zoomed
        const startX = e.clientX;
        const startWidth = item.offsetWidth;

        const move = ev => {
            const next = ((startWidth + (ev.clientX - startX) / scale) / total) * 100;
            latest.current = Math.round(Math.min(100, Math.max(MIN_WIDTH, next)) * 10) / 10;
            setLive(latest.current);
        };
        const up = () => {
            handle.removeEventListener("pointermove", move);
            handle.removeEventListener("pointerup", up);
            updateAttributes({ width: latest.current });
            setLive(null);
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
    };

    return (
        <NodeViewWrapper
            as="span"
            className={`${styles["item"]} ${selected ? styles["item--selected"] : ""}`}
            style={{ "--w": shown }}
        >
            <span ref={box} className={styles["item__frame"]}>
                {kind === "video" ? (
                    <video src={mediaUrl(src)} controls loop muted playsInline preload="metadata" />
                ) : (
                    <img src={mediaUrl(src)} alt={caption || ""} draggable={false} />
                )}

                <span className={styles["item__tools"]} contentEditable={false}>
                    <span className={styles["item__tools-group"]}>
                        {PRESETS.map(([w, label]) => (
                            <button
                                key={w}
                                type="button"
                                className={Math.round(shown) === w ? styles["on"] : ""}
                                onClick={() => updateAttributes({ width: w })}
                            >
                                {label}
                            </button>
                        ))}
                    </span>
                    <button type="button" className={styles["item__tools-remove"]} onClick={deleteNode}>
                        Remove
                    </button>
                </span>

                <span
                    className={styles["item__handle"]}
                    onPointerDown={startResize}
                    contentEditable={false}
                    title="Drag to resize"
                />
            </span>

            <input
                className={styles["item__caption"]}
                type="text"
                placeholder="Caption"
                value={caption}
                onChange={e => updateAttributes({ caption: e.target.value })}
            />
        </NodeViewWrapper>
    );
}

// An image, GIF or video placed inside a paragraph, so several can sit in one row
export const Media = Node.create({
    name: "media",
    group: "inline",
    inline: true,
    atom: true,
    draggable: true,

    addAttributes() {
        return {
            src: { default: null },
            kind: { default: "image" },
            width: { default: 50 },
            caption: { default: "" },
        };
    },

    parseHTML() {
        return [{ tag: "span[data-media]" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["span", mergeAttributes({ "data-media": "" }, HTMLAttributes)];
    },

    addNodeView() {
        return ReactNodeViewRenderer(MediaView);
    },
});
