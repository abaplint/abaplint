import {seq, Expression, plus, alt, tok, optPrio, altPrio, ver} from "../combi";
import {WParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {ComponentChain, ComponentName, Field, Source} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class CorrespondingBodyMapping extends Expression {
  public getRunnable(): IStatementRunnable {
    // "t1 = DEFAULT val" and "t1 = s1 DEFAULT val", from 7.58
    const dflt = ver(Release.v758, seq("DEFAULT", Source));
    // "t1 = s1 DISCARDING DUPLICATES" for tabular components
    const discarding = ver(Release.v751, "DISCARDING DUPLICATES");
    const single = seq(ComponentName, "=", altPrio(dflt, seq(ComponentChain, optPrio(dflt), optPrio(discarding))));

    // mapping rule for a sub structure or tabular component, with its own MAPPING and EXCEPT
    const nested = seq(
      tok(WParenLeftW),
      single,
      optPrio(CorrespondingBodyMapping),
      optPrio(seq("EXCEPT", alt(plus(Field), "*"))),
      tok(WParenRightW));

    const mapping = seq("MAPPING", plus(alt(single, nested)));
    return mapping;
  }
}
