import {seq, Expression, plus, ver, optPrio, opt, alt} from "../combi";
import {Source, Field, CorrespondingBodyBase, CorrespondingBodyMapping, SimpleName, ComponentName, ComponentChain} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class CorrespondingBody extends Expression {
  public getRunnable(): IStatementRunnable {
    const discarding = ver(Release.v751, "DISCARDING DUPLICATES");

    // "EXACT DEEP" and "DEEP EXACT" are both allowed, not prioritized as the source might be named exact or deep
    const exactDeep = alt(seq("EXACT", optPrio("DEEP")), seq("DEEP", optPrio("EXACT")));

    // lookup table, "itab FROM lookup_tab USING [KEY key_name] s1 = t1 s2 = t2 ..."
    const lookup = seq("FROM", Source, "USING",
                       optPrio(seq("KEY", SimpleName)),
                       plus(seq(ComponentName, "=", ComponentChain)));

    return seq(
      opt(exactDeep),
      optPrio(CorrespondingBodyBase),
      Source,
      optPrio(lookup),
      optPrio(discarding),
      optPrio(CorrespondingBodyMapping),
      optPrio("CHANGING CONTROL"),
      optPrio(seq("MAPPING FROM ENTITY", optPrio("USING CONTROL"))), // todo, version something?
      optPrio(seq("EXCEPT", alt(plus(Field), "*"))),
    );
  }
}
