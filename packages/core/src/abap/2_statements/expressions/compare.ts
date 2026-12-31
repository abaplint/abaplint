import {seq, ver, tok, plus, optPrio, star, altPrio, Expression, AlsoIn} from "../combi";
import {FieldSub, ClassName, Constant, Source, MethodCallChain, CompareOperator, SourceFieldSymbolChain, SelectionTable} from ".";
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

// a predicative method call, or a predicate function like contains( ), the release is checked in syntax
    const predicate = MethodCallChain;

    const rett = seq(Source, altPrio(seq(CompareOperator, Source), inn, between, sopt));

    const fsassign = seq(SourceFieldSymbolChain, "IS", optPrio("NOT"), "ASSIGNED");

    const ret = seq(star("NOT"), altPrio(rett, predicate, fsassign, SelectionTable));

    return ret;
  }
}