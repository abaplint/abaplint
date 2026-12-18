import {seq, opt, alt, ver, Expression, optPrio, altPrio, per, plus, AlsoIn} from "../combi";
import {Let, Source, InlineFieldDefinition, Cond, ComponentCond, LoopGroupByComponent, InlineLoopDefinition, SimpleName, TargetField, TargetFieldSymbol} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class For extends Expression {
  public getRunnable(): IStatementRunnable {
    const where = seq("WHERE (", ComponentCond, ")");
    const from = seq("FROM", Source);
    const to = seq("TO", Source);
    const step = ver(Release.v757, seq("STEP", Source), {also: AlsoIn.OpenABAP});
    const inn = seq(InlineLoopDefinition, optPrio(per(from, to, step)), optPrio(where));
    const then = seq("THEN", Source);
    const whil = seq(altPrio("UNTIL", "WHILE"), Cond);
    const itera = seq(InlineFieldDefinition, opt(then), whil);

    const groupBy = seq("GROUP BY",
                        alt(Source, seq("(", plus(LoopGroupByComponent), ")")),
                        opt(seq(alt("ASCENDING", "DESCENDING"), opt("AS TEXT"))),
                        opt("WITHOUT MEMBERS"));

    const t = alt(TargetField, TargetFieldSymbol);
    const index = seq("INDEX INTO", TargetField);
    const key = seq("USING KEY", SimpleName);
    // the name of the group is optional, without it the group is bound to the work area or field symbol behind OF,
    // IN GROUP groups the members of a group again
    const groups = ver(Release.v740sp08, seq("GROUPS", opt(t), "OF", t, "IN", opt("GROUP"), Source,
                                             optPrio(per(index, key, from, to, step)),
                                             optPrio(where),
                                             groupBy), {also: AlsoIn.OpenABAP});

    const f = seq("FOR", alt(itera, inn, groups), optPrio(Let));

    return ver(Release.v740sp05, f, {also: AlsoIn.OpenABAP});
  }
}
