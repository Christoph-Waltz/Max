import { Node, mergeAttributes, ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import styles from "./css/Media.module.scss";

const SIZES = [["s", "S"], ["m", "M"], ["l", "L"], ["full", "Full"]];
const ALIGNS = [["left", "Left"], ["center", "Center"], ["right", "Right"]];

// Files are stored as /storage/..., the dev proxy and the server both serve them under /api
const mediaUrl = src => (src?.startsWith("/storage") ? `/api${src}` : src);

function MediaView({ node, updateAttributes, deleteNode, selected }) {
    const { src, kind, size, align, caption } = node.attrs;

    return (
        <NodeViewWrapper
            as="figure"
            className={`${styles["media"]} ${styles[`media--${size}`]} ${styles[`media--${align}`]} ${selected ? styles["media--selected"] : ""}`}
            data-drag-handle
        >
            <div className={styles["media__frame"]}>
                {kind === "video" ? (
                    <video src={mediaUrl(src)} controls loop muted playsInline preload="metadata" />
                ) : (
                    <img src={mediaUrl(src)} alt={caption || ""} draggable={false} />
                )}

                <div className={styles["media__tools"]} contentEditable={false}>
                    <div className={styles["media__tools-group"]}>
                        {SIZES.map(([v, l]) => (
                            <button
                                key={v}
                                type="button"
                                className={size === v ? styles["on"] : ""}
                                onClick={() => updateAttributes({ size: v })}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                    <div className={styles["media__tools-group"]}>
                        {ALIGNS.map(([v, l]) => (
                            <button
                                key={v}
                                type="button"
                                className={align === v ? styles["on"] : ""}
                                onClick={() => updateAttributes({ align: v })}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                    <button type="button" className={styles["media__tools-remove"]} onClick={deleteNode} aria-label="Remove">
                        Remove
                    </button>
                </div>
            </div>

            <input
                className={styles["media__caption"]}
                type="text"
                placeholder="Caption"
                value={caption}
                onChange={e => updateAttributes({ caption: e.target.value })}
            />
        </NodeViewWrapper>
    );
}

// An image, GIF or video placed between paragraphs
export const Media = Node.create({
    name: "media",
    group: "block",
    atom: true,
    draggable: true,

    addAttributes() {
        return {
            src: { default: null },
            kind: { default: "image" },
            size: { default: "m" },
            align: { default: "center" },
            caption: { default: "" },
        };
    },

    parseHTML() {
        return [{ tag: "figure[data-media]" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["figure", mergeAttributes({ "data-media": "" }, HTMLAttributes)];
    },

    addNodeView() {
        return ReactNodeViewRenderer(MediaView);
    },
});
