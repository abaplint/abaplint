import {seq, ver, tok, plus, optPrio, star, altPrio, Expression, AlsoIn, nextIs1} from "../combi";
import {FieldSub, ClassName, Constant, Source, MethodCallChain, CompareOperator, SourceFieldSymbolChain} from ".";
import {WParenLeft, ParenRightW} from "../../1_lexer/tokens";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class Compare extends Expression {
  public getRunnable(): IStatementRunnable {
    const val = altPrio(FieldSub, Constant);

    const list = seq(tok(WParenLeft),
                     val,
                     plus(seq(",", val)),
                     tok(ParenRightW));

    const inn = seq(optPrio("NOT"), "IN", altPrio(Source, list));

    const sopt = seq("IS",
                     optPrio("NOT"),
                     altPrio("SUPPLIED",
                             "BOUND",
                             ver(Release.v750, seq("INSTANCE OF", ClassName), {also: AlsoIn.OpenABAP}),
                             "REQUESTED",
                             "INITIAL"));

    const between = seq(optPrio("NOT"), "BETWEEN", Source, "AND", Source);

// https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-us/abennews-740_sp08-expressions.html
// but also seems to work in v740sp05, blah
    const predicateMethod = ver(Release.v740sp08, MethodCallChain, {also: AlsoIn.OpenABAP});

// predicate functions, https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abennews-71-logical_expressions.htm
// and line_exists( ), https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abennews-740-itab.htm
    const predicateFunction = ver(Release.v702, seq(nextIs1("CONTAINS", "CONTAINS_ANY_OF", "CONTAINS_ANY_NOT_OF", "MATCHES"), MethodCallChain));
    const lineExists = ver(Release.v740sp02, seq(nextIs1("LINE_EXISTS"), MethodCallChain));

    const predicate = altPrio(predicateMethod, predicateFunction, lineExists);

    const rett = seq(Source, altPrio(seq(CompareOperator, Source), inn, between, sopt));

    const fsassign = seq(SourceFieldSymbolChain, "IS", optPrio("NOT"), "ASSIGNED");

    const ret = seq(star("NOT"), altPrio(rett, predicate, fsassign));

    return ret;
  }
}