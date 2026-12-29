import {seq, Expression, plus, alt, tok, optPrio, altPrio, ver, AlsoIn} from "../combi";
import {WParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {ComponentChain, ComponentName, Field, Source} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class CorrespondingBodyMapping extends Expression {
  public getRunnable(): IStatementRunnable {
    // "t1 = DEFAULT val" and "t1 = s1 DEFAULT val", from 7.58
    const dflt = ver(Release.v758, seq("DEFAULT", Source), {also: AlsoIn.OpenABAP});
    const single = seq(ComponentName, "=", altPrio(dflt, seq(ComponentChain, optPrio(dflt))));

    // "t1 = s1 DISCARDING DUPLICATES" for tabular components, not together with DEFAULT
    const discarding = seq(ComponentName, "=", ComponentChain, ver(Release.v751, "DISCARDING DUPLICATES", {also: AlsoIn.OpenABAP}));

    const except = seq("EXCEPT", alt(plus(Field), "*"));

    // mapping rule for a sub structure or tabular component, with its own MAPPING and EXCEPT,
    // behind DISCARDING DUPLICATES at least one of the two is expected
    const nested = seq(
      tok(WParenLeftW),
      altPrio(
        seq(discarding, altPrio(seq(CorrespondingBodyMapping, optPrio(except)), except)),
        seq(single, optPrio(CorrespondingBodyMapping), optPrio(except))),
      tok(WParenRightW));

    const mapping = seq("MAPPING", plus(altPrio(discarding, single, nested)));
    return mapping;
  }
}
