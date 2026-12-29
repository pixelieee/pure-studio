// What git said when something failed, for the user to read: its own words, but where it could say nothing, ours.
import { GIT_UNSTARTED } from "../../shared/bridge.ts";
import { state } from "../state/state.ts";
import { langOf, translator } from "../words.ts";

export const gitSays = (why: string): string =>
  why === GIT_UNSTARTED ? translator(langOf(state.boot))("系统繁忙，git 未能启动，请稍后再试") : why;
