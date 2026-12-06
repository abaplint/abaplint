import {seq, optPrio, altPrio, starPrio, Expression, ver, AlsoIn, regex as reg} from "../combi";
import {SQLCond} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {Release} from "../../../version";
import {SQLJoinSource} from "./sql_join_source";

export class SQLJoin extends Expression {
  public getRunnable(): IStatementRunnable {
    const joinType = seq(optPrio(altPrio("INNER", "LEFT OUTER", "LEFT", "RIGHT OUTER", "RIGHT")), "JOIN");

    const joinTag = optPrio(ver(Release.v795, reg(/^#[A-Z][A-Z0-9_]*$/i)));

    // nested join without parentheses, the ON conditions close inner to outer,
    // "INNER JOIN c JOIN d ON c~k = d~k ON c~k = a~k"
    const nested = starPrio(new SQLJoin());

    const join = seq(joinType, joinTag, new SQLJoinSource(), nested, "ON", SQLCond);

    const crossJoin = ver(Release.v750, seq("CROSS JOIN", joinTag, new SQLJoinSource()), {also: AlsoIn.OpenABAP});

    return altPrio(crossJoin, join);
  }
}