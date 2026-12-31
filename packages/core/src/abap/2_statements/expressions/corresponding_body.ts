import {seq, Expression, plus, ver, optPrio, opt, alt, altPrio, starPrio, tok, AlsoIn} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {Source, Field, CorrespondingBodyBase, CorrespondingBodyMapping, SimpleName, ComponentName, ComponentChain} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class CorrespondingBody extends Expression {
  public getRunnable(): IStatementRunnable {
    const discarding = ver(Release.v751, "DISCARDING DUPLICATES", {also: AlsoIn.OpenABAP});

    // "EXACT DEEP" and "DEEP EXACT" are both allowed, not prioritized as the source might be named exact or deep
    const exactDeep = alt(seq("EXACT", optPrio("DEEP")), seq("DEEP", optPrio("EXACT")));

    // a key component of the lookup table, can be a component of a nested structure, "s-a"
    const keyComponent = seq(ComponentName, starPrio(seq(tok(Dash), ComponentName)));

    // lookup table, "itab FROM lookup_tab USING [KEY key_name] s1 = t1 s2 = t2 ..."
    const lookup = seq("FROM", Source, "USING",
                       optPrio(seq("KEY", SimpleName)),
                       plus(seq(keyComponent, "=", ComponentChain)));

    // the counterpart of "MAPPING FROM ENTITY", no other additions are expected to be possible behind the source,
    // while "MAPPING to = a" is a mapping of a component called "to"
    const toEntity = seq("MAPPING TO ENTITY", optPrio("CHANGING CONTROL"));

    const fromEntity = seq("MAPPING FROM ENTITY", optPrio("USING CONTROL")); // todo, version something?

    const explicit = seq(
      optPrio(CorrespondingBodyMapping),
      optPrio(seq("EXCEPT", alt(plus(Field), "*"))),
    );

    // the "%control" of a derived type, expected to be in front of the lookup table, the mapping and EXCEPT
    const control = altPrio("USING CONTROL", "CHANGING CONTROL");

    const additions = seq(
      optPrio(discarding),
      altPrio(seq(control, optPrio(lookup), explicit),
              seq(optPrio(lookup), altPrio(fromEntity, explicit))),
    );

    return seq(
      opt(exactDeep),
      optPrio(CorrespondingBodyBase),
      Source,
      altPrio(toEntity, additions),
    );
  }
}
