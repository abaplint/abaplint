import {seq, opt, star, ver, tok, altPrio, plus, alt, Expression, AlsoIn} from "../combi";
import {ClassName, ComponentChainSimple, FieldSub, Constant, Source, CompareOperator} from ".";
import {WParenLeft, ParenRightW} from "../../1_lexer/tokens";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ComponentCompare extends Expression {
  public getRunnable(): IStatementRunnable {
    const val = alt(FieldSub, Constant);

    const list = seq(tok(WParenLeft),
                     val,
                     plus(seq(",", val)),
                     tok(ParenRightW));

    const inn = seq(opt("NOT"), "IN", altPrio(Source, list));

    const sopt = seq("IS",
                     opt("NOT"),
                     altPrio("SUPPLIED",
                             "BOUND",
                             ver(Release.v750, seq("INSTANCE OF", ClassName), {also: AlsoIn.OpenABAP}),
                             "REQUESTED",
                             "ASSIGNED",
                             "INITIAL"));

    const between = seq(opt("NOT"), "BETWEEN", Source, "AND", Source);

    const rett = seq(ComponentChainSimple, altPrio(seq(CompareOperator, Source), inn, between, sopt));

    const ret = seq(star("NOT"), rett);

    return ret;
  }
}