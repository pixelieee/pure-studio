// Mermaid, loaded with the first diagram. What comes back is the text of an SVG; diagram.tsx shows it as an image.
import mermaid from "mermaid";

const LOOK = {
  light: { ground: "#ffffff", box: "#f4f4f5", edge: "#c3c3c8", ink: "#17171a", line: "#67676d", group: "#fafafa" },
  dark: { ground: "#131315", box: "#29292d", edge: "#4f4f57", ink: "#f3f3f4", line: "#9b9ba2", group: "#1c1c1f" },
};
let count = 0;

/** Draw a diagram; rejects when the text is not one. */
export async function draw(text: string, dark: boolean): Promise<string> {
  const c = LOOK[dark ? "dark" : "light"];
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: "base",
    // The fonts of the system: an image can't use the window's own.
    fontFamily: '"Segoe UI", "Noto Sans SC", "Microsoft YaHei UI", "PingFang SC", sans-serif',
    flowchart: { nodeSpacing: 36, rankSpacing: 36, padding: 10, wrappingWidth: 260 },
    themeVariables: {
      darkMode: dark,
      background: c.ground,
      primaryColor: c.box,
      primaryBorderColor: c.edge,
      primaryTextColor: c.ink,
      secondaryColor: c.group,
      tertiaryColor: c.group,
      tertiaryBorderColor: c.edge,
      lineColor: c.line,
      textColor: c.ink,
      edgeLabelBackground: c.ground,
      fontSize: "14px",
    },
  });
  return (await mermaid.render(`diagram-${++count}`, text)).svg;
}
