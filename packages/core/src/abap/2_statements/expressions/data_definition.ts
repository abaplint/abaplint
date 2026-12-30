import {seq, alt, opt, per, Expression, optPrio, ver, altPrio} from "../combi";
import * as Expressions from ".";
import {IStatementRunnable} from "../statement_runnable";
import {Release} from "../../../version";
import {lobHandleType} from "./_lob_handle_type";

export class DataDefinition extends Expression {
  public getRunnable(): IStatementRunnable {
    const simple = opt(per("READ-ONLY",
                           Expressions.Type,
                           Expressions.Length,
                           Expressions.Decimals,
                           Expressions.Value));

    const boxed = ver(Release.v702, "BOXED");

    return seq(Expressions.DefinitionName,
               optPrio(Expressions.ConstantFieldLength),
               altPrio(ver(Release.v731, lobHandleType()), alt(simple, Expressions.TypeTable, Expressions.TypeStructure)),
               optPrio(boxed));

  }
}