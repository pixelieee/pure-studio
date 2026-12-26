// Where the user types. It holds no hints: the page around it says what is going on. Which key sends is the user's choice; Shift+Enter always breaks the line.
import { type ReactNode, useEffect, useRef } from "react";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { addPictures, dropPicture, interrupt, submit, type, unquote } from "../state/messages.ts";
import { configure } from "../state/settings.ts";
import { front, type State } from "../state/state.ts";
import { Quotes } from "../talk/quote.tsx";
import { Thumbs } from "../talk/thumbs.tsx";
import { commandsFor } from "./commands.ts";
import { useOffers, write } from "./offers.tsx";
import { ModelPicker, ModePicker, SwarmOn } from "./pickers.tsx";
import { Usage } from "./usage.tsx";

export function Composer({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLTextAreaElement>(null);
  const task = front(state);
  const draft = task ? task.draft : state.draft;
  const agent = task ? task.state : state.fresh;
  const running = !!task?.thread.running;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another task came to the front
  useEffect(() => box.current?.focus(), [state.open]);
  const quotes = task?.quotes ?? [];
  const pictures = task ? task.pictures : state.pictures;
  const empty = !draft.trim() && !quotes.length && !pictures.length;
  const files = useRef<HTMLInputElement>(null);
  const stop = running && empty;
  const place = { project: task?.project ?? state.project ?? "", task: state.open, text: draft };
  const offers = useOffers(box, place, commandsFor(state, t), () => void submit());
  /** As if "@" was typed: at the caret, as a word of its own. */
  const nameFile = () => {
    const { value, selectionStart: at, selectionEnd: end } = box.current!;
    write(box.current!, at, end, /[\w.+/-]$/.test(value.slice(0, at)) ? " @" : "@");
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a place to drop pictures on; the button does the same
    <div
      className="say"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void addPictures(e.dataTransfer.files);
      }}
    >
      <Quotes quotes={quotes} drop={unquote} />
      <Thumbs pictures={pictures} drop={dropPicture} />
      <textarea
        ref={box}
        id="message"
        rows={1}
        className={task ? "" : "tall"}
        aria-label={t("消息")}
        aria-autocomplete="list"
        {...offers.aria}
        value={draft}
        onChange={(e) => {
          type(e.target.value);
          // An input method is not disturbed; what it wrote is looked at when it is done.
          if (!(e.nativeEvent as InputEvent).isComposing) offers.look();
        }}
        onCompositionEnd={offers.look}
        onSelect={offers.follow}
        onBlur={offers.close}
        onPaste={(e) => {
          if (!e.clipboardData.files.length) return;
          e.preventDefault();
          void addPictures(e.clipboardData.files);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || offers.key(e)) return;
          const ctrl = e.ctrlKey || e.metaKey;
          if (e.key !== "Enter" || e.shiftKey) return;
          if (ctrl !== (state.boot?.settings.enter === "line") || (ctrl && empty)) return;
          e.preventDefault();
          e.stopPropagation(); // what is written goes out; it does not answer a question too
          void submit();
        }}
      />
      {offers.list}
      <div className="bar">
        <Menu label={t("添加")} icon="plus" bare className="adds">
          {(close) => (
            <>
              <Entry
                name={t("图片")}
                on={false}
                pick={() => {
                  close();
                  files.current?.click();
                }}
              />
              <Entry
                name={t("文件")}
                on={false}
                pick={() => {
                  close();
                  nameFile();
                }}
              />
              {agent?.swarm !== undefined && !running && (
                <Entry
                  name={t("协作")}
                  note={t("把活分给几个 agent")}
                  on={agent.swarm}
                  pick={() => {
                    close();
                    void configure({ swarm: !agent.swarm });
                  }}
                />
              )}
            </>
          )}
        </Menu>
        <input
          ref={files}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void addPictures(e.target.files ?? []);
            e.target.value = "";
          }}
        />
        {agent && <ModelPicker agent={agent} models={state.models} running={running} />}
        {state.trouble && (
          <span className="trouble cut" role="alert" title={state.trouble}>
            {state.trouble}
          </span>
        )}
        <span className="fill" />
        {task && <Usage key={task.id} task={task} packs={state.packs} />}
        {agent?.swarm && <SwarmOn running={running} />}
        {agent && <ModePicker agent={agent} />}
        <button
          type="button"
          className="send"
          aria-label={t(stop ? "停止" : "发送")}
          title={t(stop ? "停止" : "发送")}
          disabled={!stop && empty}
          onClick={() => (stop ? interrupt() : void submit())}
        >
          {stop ? <span className="square" /> : <Icon name="up" />}
        </button>
      </div>
    </div>
  );
}
