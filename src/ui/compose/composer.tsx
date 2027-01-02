// Where the user types. It holds no hints: the page around it says what is going on. Which key sends is the user's choice; Shift+Enter always breaks the line.
import { type ReactNode, useEffect, useRef } from "react";
import { isBoard } from "../../shared/picked.ts";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { modelsAt, stopCompact } from "../state/settings.ts";
import { agentAt, front, type State } from "../state/state.ts";
import { dropPicture, interrupt, submit, type } from "../state/tasks/messages.ts";
import { seekTaken } from "../state/view.ts";
import { toldPlainly } from "../talk/after/failure-text.ts";
import { Quotes } from "../talk/notes/quote.tsx";
import { Thumbs } from "../talk/pictures/thumbnails.tsx";
import { halting } from "../talk/thread.ts";
import { Adds, addFiles } from "./adds.tsx";
import { commandsFor } from "./commands.ts";
import { GuestPicker, ModelPicker } from "./model-menu.tsx";
import { useOffers } from "./offers.tsx";
import { ModePicker, SwarmOn } from "./pickers.tsx";
import { Usage } from "./usage.tsx";
import { useVoice } from "./voice.tsx";

export function Composer({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLTextAreaElement>(null);
  const task = front(state);
  const draft = task ? task.draft : state.draft;
  const agent = agentAt(state);
  const guest = task ? task.guest : state.chosen;
  const models = modelsAt(state);
  const trouble = toldPlainly(state.trouble, t, guest?.name);
  const running = !!task?.thread.running;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another task came to the front
  useEffect(() => {
    // One writes on where the words end, not before them.
    box.current?.setSelectionRange(draft.length, draft.length);
    box.current?.focus();
  }, [state.open]);
  const { quotes } = task ?? state;
  const pictures = task ? task.pictures : state.pictures;
  // The board goes along with what is said, and is nothing to say by itself.
  const empty = !draft.trim() && quotes.every((q) => isBoard(q.text)) && !pictures.length;
  const stop = (running || !!task?.packing) && empty;
  const stopping = stop && (task!.packing ? !!task!.packEnds : halting(task!.thread));
  const does = t(stopping ? "正在停止" : stop ? "停止" : "发送");
  const place = { project: task?.project ?? state.project ?? "", task: state.open, text: draft };
  const offers = useOffers(box, place, commandsFor(state, t), () => void submit());
  const voice = useVoice(box, state);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a place to drop files on; the button does the same
    <div
      className="say"
      onMouseDown={(e) => {
        // Between its buttons too one means to write.
        if (!(e.target as Element).matches(".say, .bar, .fill")) return;
        e.preventDefault();
        box.current?.focus();
      }}
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void addFiles(box.current!, place.project, e.dataTransfer.files);
      }}
    >
      <Quotes key={state.open} quotes={quotes} />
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
        onFocus={seekTaken}
        onBlur={offers.close}
        onPaste={(e) => {
          if (!e.clipboardData.files.length) return;
          e.preventDefault();
          void addFiles(e.currentTarget, place.project, e.clipboardData.files);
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
      {voice.bar}
      <div className="bar" hidden={!!voice.bar}>
        <Adds box={box} project={place.project} task={task} agent={agent} guest={!!guest} look={offers.look} />
        {guest ? (
          <GuestPicker
            name={guest.name}
            agent={agent}
            models={models}
            next={task?.next}
            fresh={!task}
            starting={!task && !agent && !state.chosen?.trouble}
          />
        ) : (
          agent && <ModelPicker agent={agent} models={models} next={task?.next} fresh={!task} />
        )}
        {trouble && (
          <span className="trouble cut" role="alert" title={trouble}>
            {trouble}
          </span>
        )}
        <span className="fill" />
        {task && <Usage key={task.id} task={task} packs={state.packs && !guest} />}
        {agent?.swarm && <SwarmOn running={running} />}
        {agent && <ModePicker agent={agent} />}
        {voice.button}
        <button
          type="button"
          className={stopping ? "send stopping" : "send"}
          aria-label={does}
          title={does}
          disabled={!stop && empty}
          onClick={() => {
            if (!stop) void submit();
            else if (task!.packing) stopCompact(task!.id);
            else interrupt();
            // Also after a stop: the button goes out, and would take the keyboard with it.
            box.current?.focus();
          }}
        >
          {stop ? <span className="square" /> : <Icon name="up" />}
        </button>
      </div>
    </div>
  );
}
