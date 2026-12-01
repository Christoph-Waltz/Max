import { Mark, mergeAttributes } from "@tiptap/react";

// A quote spoken by a character. The colour is not stored in the text: it comes from the
// character (CSS variable --speaker-<id>), so changing a character's colour recolours every quote.
export const Speech = Mark.create({
    name: "speech",

    // text typed right after a quote goes back to narration
    inclusive: false,

    addOptions() {
        return { characterIds: () => [] };
    },

    addAttributes() {
        return {
            character: {
                default: null,
                parseHTML: el => el.getAttribute("data-speaker"),
                renderHTML: attrs => attrs.character ? { "data-speaker": attrs.character } : {},
            },
        };
    },

    parseHTML() {
        return [{ tag: "span[data-speaker]" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["span", mergeAttributes(HTMLAttributes, { class: "speech" }), 0];
    },

    addCommands() {
        return {
            toggleSpeech: character => ({ editor, commands }) =>
                editor.isActive("speech", { character })
                    ? commands.unsetMark("speech", { extendEmptyMarkRange: true })
                    : commands.setMark("speech", { character }),
            clearSpeech: () => ({ commands }) =>
                commands.unsetMark("speech", { extendEmptyMarkRange: true }),
        };
    },

    // Alt+1 … Alt+9 toggle the 1st … 9th character
    addKeyboardShortcuts() {
        return Object.fromEntries(
            Array.from({ length: 9 }, (_, i) => [
                `Alt-${i + 1}`,
                () => {
                    const id = this.options.characterIds()[i];
                    return id ? this.editor.commands.toggleSpeech(id) : false;
                },
            ])
        );
    },
});
