import {seq, tok, altPrio, ver, stopBefore} from "../combi";
import {Dash, InstanceArrow, ParenLeft, ParenRight, ParenRightW} from "../../1_lexer/tokens";
import {Constant} from "./constant";
import {FieldChain} from "./field_chain";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

// a text symbol, "row-(text-001)", cannot have the escape character here
const dynIdent = seq(tok(ParenLeft), stopBefore("!TEXT", "-"));
const dynClose = altPrio(tok(ParenRight), tok(ParenRightW));
const dynInside = altPrio(new FieldChain(), Constant);

export function dynComp(...inside: IStatementRunnable[]): IStatementRunnable {
  return ver(Release.v757, seq(tok(Dash), dynIdent, dynInside, ...inside, dynClose));
}

export function dynAttr(): IStatementRunnable {
  return ver(Release.v756, seq(tok(InstanceArrow), dynIdent, dynInside, dynClose));
}
