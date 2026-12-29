// A part of the window that could not be drawn says so in its own place. Without it React takes down the whole window.
import { Component, type ReactNode } from "react";
import { useWords } from "../context.ts";
import { Broken } from "./broken.tsx";

function Fallen({ why, again }: { why: string; again: () => void }): ReactNode {
  const { t } = useWords();
  return (
    <div className="fallen">
      <Broken says={t("无法显示此内容")} detail={why} covered>
        <button type="button" onClick={again}>
          {t("重试")}
        </button>
      </Broken>
    </div>
  );
}

/** Give it a key of what it shows, so that something else gets a new try by itself. */
export class Fence extends Component<{ children: ReactNode }, { why: string }> {
  override state = { why: "" };
  static getDerivedStateFromError(e: unknown): { why: string } {
    return { why: String((e instanceof Error && e.stack) || e) };
  }
  override render(): ReactNode {
    const { why } = this.state;
    return why ? <Fallen why={why} again={() => this.setState({ why: "" })} /> : this.props.children;
  }
}
