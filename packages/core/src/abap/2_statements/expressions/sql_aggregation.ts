import {seq, altPrio, tok, Expression, optPrio, ver, AlsoIn} from "../combi";
import {ParenLeft, ParenLeftW, WParenRightW, WParenRight, ParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {Release} from "../../../version";
import {SQLFunctionInput} from "./sql_function_input";
import {SQLFieldName} from "./sql_field_name";
import {SQLOver} from "./sql_over";

const lparen = altPrio(tok(ParenLeft), tok(ParenLeftW));
const rparen = altPrio(tok(WParenRightW), tok(WParenRight), tok(ParenRightW));

export class SQLAggregation extends Expression {
  public getRunnable(): IStatementRunnable {
    const arg = altPrio(ver(Release.v740sp08, SQLFunctionInput, {also: AlsoIn.OpenABAP}), SQLFieldName);
    const avgRparen = altPrio(tok(WParenRightW), tok(WParenRight), tok(ParenRightW));
    const lenDecimals = seq(tok(ParenLeftW), SQLFunctionInput, ",", SQLFunctionInput, tok(WParenRightW));
    const avgCastType = altPrio(
      seq("DEC", lenDecimals),
      seq("CURR", lenDecimals),
      seq("QUAN", lenDecimals),
      "D16N",
      "D34N",
      "FLTP",
    );

    const count = seq("COUNT", lparen, optPrio("DISTINCT"), altPrio("*", arg), rparen, optPrio(SQLOver));
    const max = seq("MAX", lparen, optPrio("DISTINCT"), arg, rparen, optPrio(SQLOver));
    const min = seq("MIN", lparen, optPrio("DISTINCT"), arg, rparen, optPrio(SQLOver));
    const sum = seq("SUM", lparen, optPrio("DISTINCT"), arg, rparen, optPrio(SQLOver));
    const avg = seq("AVG", tok(ParenLeftW), optPrio("DISTINCT"), arg,
                    optPrio(ver(Release.v751, seq("AS", avgCastType))), avgRparen, optPrio(SQLOver));
    const rank = ver(Release.v757, seq(altPrio("ROW_NUMBER", "RANK", "DENSE_RANK"), lparen, rparen, SQLOver));
    const leadLag = ver(Release.v757, seq(altPrio("LEAD", "LAG"),
                                          tok(ParenLeftW),
                                          SQLFunctionInput,
                                          optPrio(seq(",", SQLFunctionInput, optPrio(seq(",", SQLFunctionInput)))),
                                          rparen,
                                          SQLOver));
    const firstLastValue = ver(Release.v757, seq(altPrio("FIRST_VALUE", "LAST_VALUE"),
                                                 tok(ParenLeftW), SQLFunctionInput, rparen,
                                                 SQLOver));
    const stringAgg = ver(Release.v757, seq("STRING_AGG",
                                            tok(ParenLeftW),
                                            SQLFunctionInput,
                                            optPrio(seq(",", SQLFunctionInput)),
                                            rparen,
                                            optPrio(SQLOver)));
    const ntile = ver(Release.v757, seq("NTILE", tok(ParenLeftW), SQLFunctionInput, rparen, SQLOver));
    const corr = ver(Release.v757, seq(altPrio("CORR_SPEARMAN", "CORR"),
                                       tok(ParenLeftW), SQLFunctionInput, ",", SQLFunctionInput, rparen,
                                       optPrio(SQLOver)));
    const stat = ver(Release.v757, seq(altPrio("PRODUCT", "MEDIAN", "VAR", "STDDEV"),
                                       tok(ParenLeftW), SQLFunctionInput, rparen,
                                       optPrio(SQLOver)));

    return altPrio(
      rank,
      leadLag,
      firstLastValue,
      stringAgg,
      ntile,
      corr,
      stat,
      count,
      max,
      min,
      sum,
      avg,
    );
  }
}
