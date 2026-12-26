// Which model writes down what the user says: one of a service that is set up already. Without one the message box has no
// microphone.
import { type FormEvent, type ReactNode, useState } from "react";
import type { ProviderEntry } from "../../shared/protocol.ts";
import { useWords } from "../context.ts";
import { Entry, Menu } from "../parts/menu.tsx";
import { Motion } from "../parts/motion.tsx";
import { Seg } from "../parts/seg.tsx";
import { save } from "../state/settings.ts";
import { Field } from "./key-form.tsx";
import { SERVICES } from "./presets.ts";
import { Group } from "./rows.tsx";

const nameOf = (id: string): string => SERVICES.find((s) => s.id === id)?.name ?? id;
/** Known to have no speech to text of the kind that pure speaks. */
const MUTE = ["anthropic", "gemini", "deepseek"];
/** The model that a service recommends for recordings. */
const USUAL: Record<string, string> = { openai: "gpt-transcribe" };

export function Dictation({ known, voice }: { known: ProviderEntry[]; voice: string }): ReactNode {
  const { t } = useWords();
  const can = known.filter((p) => p.configured && !MUTE.includes(p.name)).map((p) => p.name);
  const [open, setOpen] = useState(false);
  const at = voice.indexOf("/");
  const [chosen, setChosen] = useState("");
  const service = can.includes(chosen) ? chosen : can.includes(voice.slice(0, at)) ? voice.slice(0, at) : (can[0] ?? "");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const model = String(new FormData(e.currentTarget).get("model")).trim();
    if (!model) return;
    save({ voice: `${service}/${model}` });
    setOpen(false);
  };
  const said = voice.startsWith(`${service}/`) ? voice.slice(service.length + 1) : (USUAL[service] ?? "");
  return (
    <Group title={t("语音输入")} foot={t("录音只发给所选的服务，转成文字后就丢弃。")}>
      <div className="service">
        <div className="setting">
          <span>{t("语音模型")}</span>
          {!open && (
            <span className="right">
              {voice && <span className="hint">{`${nameOf(voice.slice(0, at))} · ${voice.slice(at + 1)}`}</span>}
              {!can.length && !voice && <span className="hint">{t("先添加 OpenAI 或兼容接口")}</span>}
              {voice ? (
                <Menu label={`${t("语音模型")} ${t("更多")}`} icon="more" bare>
                  {(close) => (
                    <>
                      {can.length > 0 && (
                        <Entry
                          name={t("更换")}
                          on={false}
                          pick={() => {
                            close();
                            setOpen(true);
                          }}
                        />
                      )}
                      <Entry
                        name={t("移除")}
                        on={false}
                        pick={() => {
                          close();
                          save({ voice: "" });
                        }}
                      />
                    </>
                  )}
                </Menu>
              ) : (
                can.length > 0 && (
                  <button type="button" className="plain" onClick={() => setOpen(true)}>
                    {t("添加")}
                  </button>
                )
              )}
            </span>
          )}
        </div>
        <Motion on={open} kind="grow">
          <form className="form" onSubmit={submit}>
            {can.length > 1 && (
              <div className="field">
                <span>{t("服务")}</span>
                <Seg label={t("服务")} value={service} options={can.map((id): [string, string] => [id, nameOf(id)])} pick={setChosen} />
              </div>
            )}
            <Field key={service} label="模型名称" name="model" required defaultValue={said} />
            <div className="buttons">
              <button type="button" className="plain" onClick={() => setOpen(false)}>
                {t("取消")}
              </button>
              <button type="submit" className="main">
                {t("保存")}
              </button>
            </div>
          </form>
        </Motion>
      </div>
    </Group>
  );
}
