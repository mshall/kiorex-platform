// Paper surfaces for the Expo apps: spread over the brand palette in theme/index.tsx. Vendored: edit _brand/cards, not the copy.
// Contrast is checked by paper.node.test.cjs.
export const paperNative = {
  light: {
    ground: "#e7e5e0", surface: "#f8f7f4", raised: "#fcfbf8", subtle: "#efede8",
    text: "#141416", muted: "#45433d", subtleText: "#4f4c45",
    border: "#d6d3cc", hairline: "#dfdcd6", borderStrong: "#7a766c",
    danger: "#b21a1a", success: "#15602f", warning: "#87420d", info: "#03608c",
  },
  dark: {
    ground: "#2a2a2a", surface: "#363636", raised: "#404040", subtle: "#303030",
    text: "#f4f3f0", muted: "#d6d5d1", subtleText: "#cac9c5",
    border: "#545454", hairline: "#494949", borderStrong: "#999999",
    ink: "#b0abf7", onInk: "#141416", inkHover: "#c7d2fe",
    danger: "#ffa8a8", success: "#6ee7a0", warning: "#fbc25a", info: "#7dd3fc",
  },
} as const;
