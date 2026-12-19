import {seq, altPrio} from "../combi";
import {Field, FieldSymbol, TypeName} from ".";
import {InlineFieldDefinition} from "./inline_field_definition";
import {IStatementRunnable} from "../statement_runnable";

/** a variable behind INIT of REDUCE, in contrast to LET and FOR it can also be declared with TYPE.
 *  It is a subclass, so it is also found when searching for InlineFieldDefinition */
export class ReduceInitDefinition extends InlineFieldDefinition {
  public getRunnable(): IStatementRunnable {
    return altPrio(super.getRunnable(),
                   seq(altPrio(Field, FieldSymbol), "TYPE", TypeName));
  }
}
