import {Expression, seq, altPrio} from "../combi";
import {Field, FieldSymbol, Source} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class InlineFieldDefinition extends Expression {
  public getRunnable(): IStatementRunnable {
    return seq(altPrio(Field, FieldSymbol), "=", Source);
  }
}
