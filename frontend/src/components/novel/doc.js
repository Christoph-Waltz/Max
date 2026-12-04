const OLD_WIDTH = { s: 30, m: 50, l: 75, full: 100 };

// Older chapters stored each image/video as its own block with a size and alignment.
// Media now sits inside a paragraph (so several can share a row), and alignment comes from the paragraph.
export function migrateDoc(doc) {
    if (!doc?.content) return doc;
    return {
        ...doc,
        content: doc.content.map(node => {
            if (node.type !== "media") return node;
            const { size, align, ...attrs } = node.attrs ?? {};
            return {
                type: "paragraph",
                attrs: { textAlign: align && align !== "left" ? align : null },
                content: [{ ...node, attrs: { ...attrs, width: attrs.width ?? OLD_WIDTH[size] ?? 50 } }],
            };
        }),
    };
}

const mediaParagraph = nodes => ({ type: "paragraph", attrs: { textAlign: "center" }, content: nodes });

// Adds uploaded media to the document:
//  · cursor in a paragraph that only holds media → joins that row
//  · otherwise → a new centred paragraph after the current one (text is never split)
export function insertMediaNodes(editor, nodes, pos) {
    const { doc, selection } = editor.state;
    const at = Math.min(pos ?? selection.from, doc.content.size);
    const $at = doc.resolve(at);
    const chain = editor.chain().focus();

    if ($at.depth === 0) {
        chain.insertContentAt(at, mediaParagraph(nodes)).run();
        return;
    }

    const block = $at.parent;
    let mediaOnly = block.type.name === "paragraph" && block.childCount > 0;
    block.forEach(child => { if (child.type.name !== "media") mediaOnly = false; });

    if (mediaOnly) {
        chain.insertContentAt(at, nodes).run();
        return;
    }

    // keep an empty paragraph after the media when it ends up last, so you can keep typing
    const content = $at.after() === doc.content.size ? [mediaParagraph(nodes), { type: "paragraph" }] : mediaParagraph(nodes);

    if (block.type.name === "paragraph" && block.content.size === 0) {
        chain.insertContentAt({ from: $at.before(), to: $at.after() }, content).run();
    } else {
        chain.insertContentAt($at.after(), content).run();
    }
}
