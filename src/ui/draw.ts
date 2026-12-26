// Mermaid, loaded with the first diagram. What comes back is the text of an SVG; diagram.tsx shows it as an image.
import mermaid from "mermaid";

const LOOK = {
  light: { ground: "#ffffff", box: "#f1f5fc", edge: "#b9c4d6", ink: "#15181e", line: "#626a78", group: "#f8fafd" },
  dark: { ground: "#131519", box: "#262b35", edge: "#4b5566", ink: "#f1f3f6", line: "#979eaa", group: "#1b1e24" },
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
    fontFamily: '"Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif',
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
