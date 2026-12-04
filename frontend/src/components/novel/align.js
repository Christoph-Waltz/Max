import { Extension } from "@tiptap/react";

const ALIGNMENTS = ["left", "center", "right", "justify"];

// Paragraph alignment (left · center · right · justify) for paragraphs and headings.
// Left is the default and is stored as "no value".
export const Align = Extension.create({
    name: "align",

    addOptions() {
        return { types: ["heading", "paragraph"] };
    },

    addGlobalAttributes() {
        return [{
            types: this.options.types,
            attributes: {
                textAlign: {
                    default: null,
                    parseHTML: el => (ALIGNMENTS.includes(el.style.textAlign) && el.style.textAlign !== "left" ? el.style.textAlign : null),
                    renderHTML: attrs => (attrs.textAlign ? { style: `text-align: ${attrs.textAlign}` } : {}),
                },
            },
        }];
    },

    addCommands() {
        return {
            setAlign: value => ({ commands }) => {
                if (!ALIGNMENTS.includes(value)) return false;
                const textAlign = value === "left" ? null : value;
                return this.options.types.map(type => commands.updateAttributes(type, { textAlign })).some(Boolean);
            },
        };
    },

    // Alt+Shift+L / E / R / J  (Ctrl+L/E/R/J are taken by the browser)
    addKeyboardShortcuts() {
        return {
            "Alt-Shift-l": () => this.editor.commands.setAlign("left"),
            "Alt-Shift-e": () => this.editor.commands.setAlign("center"),
            "Alt-Shift-r": () => this.editor.commands.setAlign("right"),
            "Alt-Shift-j": () => this.editor.commands.setAlign("justify"),
        };
    },
});
