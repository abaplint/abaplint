import {Constant} from "./constant";
import {Release} from "../../../version";
import {DashW, ParenLeftW, WAt, WDash, WDashW, WParenRightW} from "../../1_lexer/tokens";
import {Expression, ver, seq, tok, altPrio, starPrio, AlsoIn} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {SQLAliasField} from "./sql_alias_field";
import {SQLFieldName} from "./sql_field_name";
import {SimpleSource3} from "./simple_source3";
import {Source} from "./source";
import {SQLAggregation} from "./sql_aggregation";
import {SQLFunction} from "./sql_function";
import {SQLCase} from "./sql_case";

export class SQLFunctionInput extends Expression {
  public getRunnable(): IStatementRunnable {
    const hostParen = seq(tok(ParenLeftW), Source, tok(WParenRightW));
    const at = ver(Release.v740sp05, seq(tok(WAt), altPrio(SimpleSource3, hostParen)), {also: AlsoIn.OpenABAP});
    const parenInput = seq("(", SQLFunctionInput, ")");

    const column = altPrio(parenInput, SQLCase, SQLFunction, SQLAggregation, SQLFieldName, SQLAliasField, Constant);
    const param = altPrio(column, at);

    const operator = altPrio("+", "-", "*", "/", "&&");
    // after a host expression a "-" without whitespace is a component selector, as in "@sy-mandt", not a subtraction
    const hostOperator = altPrio("+", tok(WDashW), tok(WDash), tok(DashW), "*", "/", "&&");

    return seq(starPrio(altPrio(seq(column, operator), seq(at, hostOperator))), param);
  }
}