import {SimpleFieldChain2, SQLAggregation, SQLFunction, SQLPathForColumn} from ".";
import {Release} from "../../../version";
import {DashW, WAt, WDash, WDashW, WParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {Expression, ver, seq, tok, optPrio, opt, altPrio, starPrio, plusPrio, AlsoIn} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {Constant} from "./constant";
import {SQLCond} from "./sql_cond";
import {SQLFieldName} from "./sql_field_name";
import {SQLSource} from "./sql_source";
export class SQLCase extends Expression {
  public getRunnable(): IStatementRunnable {
    const abap = seq(tok(WAt), SimpleFieldChain2);

    const field = altPrio(SQLAggregation,
                          SQLCase,
                          SQLFunction,
                          SQLPathForColumn,
                          SQLFieldName,
                          Constant);
    // a "-" without blanks is part of a name, "@sy-uname", and not a subtraction
    const operator = altPrio("+", tok(WDashW), tok(WDash), tok(DashW), "*", "/", "&&");
    const sub = seq(operator, optPrio(tok(WParenLeftW)), field, optPrio(tok(WParenRightW)));

    const source = altPrio(SQLCase, SQLAggregation, SQLFunction, SQLFieldName, SQLSource, Constant);
    const parenSource = seq(tok(WParenLeftW), source, tok(WParenRightW));
    const val = altPrio(SQLCond, Constant, abap);
    const when = seq("WHEN", val, "THEN", altPrio(parenSource, seq(optPrio("-"), source)), starPrio(sub));
    const else_ = seq("ELSE", altPrio(parenSource, seq(optPrio("-"), source)));

    return ver(Release.v740sp05, seq("CASE", opt(altPrio(SQLFieldName, abap, Constant)), plusPrio(when), optPrio(else_), "END"), {also: AlsoIn.OpenABAP});
  }
}