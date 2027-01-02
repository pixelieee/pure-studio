// The agents of other makers: which are on this computer, and whether somebody is signed in to them. They sign in
// themselves.
import { type ReactNode, useEffect, useState } from "react";
import { useWords } from "../../context.ts";
import { Spinner } from "../../parts/icons.tsx";
import { Sure } from "../../parts/sure.tsx";
import { choose } from "../../state/agents/chosen.ts";
import { askOthers, loadOthers, type Other, signIn, signOut, stopSignIn } from "../../state/agents/other-makers.ts";
import type { State } from "../../state/state.ts";
import { newTask } from "../../state/tasks/tasks.ts";
import { Row, Trouble } from "../extensions/parts.tsx";
import { Group } from "../rows.tsx";

function One({ one }: { one: Other }): ReactNode {
  const { t, lang } = useWords();
  const [told, setTold] = useState(false);
  const [leaves, setLeaves] = useState(false);
  const { id, name, found, standing, signing, typed, typedOut, trouble } = one;
  const page = (address: string) => (
    <button type="button" className="plain" title={address} onClick={() => void window.studio.openOutside(address).catch(() => {})}>
      {t("安装说明")}
    </button>
  );
  const signs = standing && !standing.signedIn;
  const stands = standing && t(standing.signedIn ? "已登录" : standing.signedIn === null ? "不清楚是否已登录" : "未登录");
  const command = signs ? typed : typedOut;
  const note = [standing?.version, told && command && `${t("在终端里运行")} ${command}`].filter(Boolean);
  return (
    <div className="other">
      <Row name={name} note={note.join(" · ")} off={!found}>
        {signing ? (
          <span className="hint">{t(signing === "in" ? "等待登录" : "正在退出登录")}</span>
        ) : found ? (
          stands ? (
            <span className="hint">{stands}</span>
          ) : (
            <Spinner label={t("正在查看")} />
          )
        ) : (
          <span className="hint">{t("未安装")}</span>
        )}
        {signing ? (
          <button type="button" className="plain" onClick={() => stopSignIn(id)}>
            {t("取消")}
          </button>
        ) : (
          signs && (
            <button
              type="button"
              className="plain"
              aria-label={`${name} ${t("登录")}`}
              onClick={() => (typed ? setTold(true) : void signIn(id))}
            >
              {t("登录")}
            </button>
          )
        )}
        {standing?.signedIn && !signing && (
          <button
            type="button"
            className="plain"
            aria-label={`${name} ${t("新任务")}`}
            onClick={() => {
              newTask();
              choose(one);
            }}
          >
            {t("新任务")}
          </button>
        )}
        {standing?.signedIn && !signing && (
          <button
            type="button"
            className="plain"
            aria-label={`${name} ${t("退出登录")}`}
            onClick={() => (typedOut ? setTold(true) : setLeaves(true))}
          >
            {t("退出登录")}
          </button>
        )}
        {!found && page(one.page)}
      </Row>
      {leaves && (
        <Sure
          title={lang === "zh" ? `退出 ${name} 的登录？` : `Sign out of ${name}?`}
          text={t("这台电脑上的该程序也会一并退出，已有的对话会保留。")}
          yes={t("退出登录")}
          act={() => void signOut(id)}
          close={() => setLeaves(false)}
        />
      )}
      <Trouble>{trouble}</Trouble>
    </div>
  );
}

export function Others({ state }: { state: State }): ReactNode {
  const { t } = useWords();
  useEffect(() => {
    void askOthers();
    // Back from the page that tells how to install one.
    const again = () => void loadOthers();
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, []);
  if (!state.others?.length) return null;
  return (
    <Group title={t("其他 agent")}>
      {state.others.map((one) => (
        <One key={one.id} one={one} />
      ))}
    </Group>
  );
}
