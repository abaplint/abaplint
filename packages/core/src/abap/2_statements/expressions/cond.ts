import {seq, altPrio, starPrio, Expression, ver, star, alt} from "../combi";
import {Compare, FieldChain} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {CondSub} from "./cond_sub";
import {Release} from "../../../version";

export class Cond extends Expression {
  public getRunnable(): IStatementRunnable {
    const operator = altPrio("AND", "OR", ver(Release.v702, "EQUIV"));
// a data object on its own, "IF flag.", is short for "IF flag IS NOT INITIAL."
// tried last, as "NOT" is also a valid field name and would hide "NOT ( ... )"
    const single = ver(Release.Newest, seq(star("NOT"), FieldChain));
    // not altPrio, Compare also matches the start of "lo_obj->flag" as a selection table
    const cnd = alt(altPrio(Compare, CondSub), single);
    const ret = seq(cnd, starPrio(seq(operator, cnd)));
    return ret;
  }
}