import {plusPrio, seq, ver, tok, Expression, optPrio, altPrio, AlsoIn} from "../combi";
import {Constant, SQLFieldName, SQLAggregation, SQLCase, SQLAsName, SimpleFieldChain2, SQLTypedLiteral} from ".";
import {Release} from "../../../version";
import {DashW, ParenLeftW, WAt, WDash, WDashW, WParenLeftW, WParenRight, WParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {SQLFunction} from "./sql_function";
import {SQLPathForColumn} from "./sql_path_for_column";


export class SQLField extends Expression {
  public getRunnable(): IStatementRunnable {

    const atParen = seq(tok(ParenLeftW), SimpleFieldChain2, tok(WParenRightW));
    const abap = ver(Release.v740sp05, seq(tok(WAt), altPrio(SimpleFieldChain2, atParen)), {also: AlsoIn.OpenABAP});

    // a "-" without blanks is part of a name, "@sy-uname", and not a subtraction
    const operator = altPrio("+", tok(WDashW), tok(WDash), tok(DashW), "*", "/", "&&");

    const as = seq("AS", SQLAsName);

    const parenFieldName = seq(tok(WParenLeftW), altPrio(SQLFieldName, Constant), altPrio(tok(WParenRightW), tok(WParenRight)));

    const fieldNoAgg = altPrio(SQLCase,
                               SQLFunction,
                               SQLPathForColumn,
                               SQLTypedLiteral,
                               SQLFieldName,
                               abap,
                               Constant,
                               parenFieldName);

    const field = altPrio(SQLAggregation, fieldNoAgg);

    const parenField = seq(tok(WParenLeftW), field, tok(WParenRightW));
    const parenFieldNoAgg = seq(tok(WParenLeftW), fieldNoAgg, tok(WParenRightW));

    const subNoAgg = plusPrio(seq(operator, altPrio(parenFieldNoAgg, fieldNoAgg)));
    const arithNoAgg = ver(Release.v740sp05, subNoAgg, {also: AlsoIn.OpenABAP});

    const subWithAgg = plusPrio(seq(operator, altPrio(parenField, field)));
    const arithWithAgg = ver(Release.v754, subWithAgg, {also: AlsoIn.OpenABAP});

    const arith = altPrio(arithWithAgg, arithNoAgg);

    const arithSequence = seq(optPrio("-"), field, optPrio(arith));
    const parenArithSequence = seq(tok(WParenLeftW), optPrio("-"), arithSequence, tok(WParenRightW));

    const subExtWithAgg = plusPrio(seq(operator, altPrio(parenArithSequence, parenField, field)));
    const subExtNoAgg = plusPrio(seq(operator, altPrio(parenArithSequence, parenFieldNoAgg, fieldNoAgg)));
    const arithExt = altPrio(ver(Release.v754, subExtWithAgg, {also: AlsoIn.OpenABAP}),
                             ver(Release.v740sp05, subExtNoAgg, {also: AlsoIn.OpenABAP}));

    return seq(altPrio(
      seq(parenArithSequence, optPrio(arithExt)),
      arithSequence,
    ), optPrio(as));
  }
}
