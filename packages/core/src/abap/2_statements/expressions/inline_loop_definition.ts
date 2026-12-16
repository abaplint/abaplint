import {Expression, seq, opt, altPrio, optPrio} from "../combi";
import {TargetField, Source, TargetFieldSymbol, SimpleName} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class InlineLoopDefinition extends Expression {
  public getRunnable(): IStatementRunnable {
    const index = seq("INDEX INTO", TargetField);
    const key = seq("USING KEY", SimpleName);
    // the two additions can be specified in any order
    const additions = altPrio(seq(index, optPrio(key)), seq(key, optPrio(index)));
    return seq(altPrio(TargetFieldSymbol, TargetField), "IN", opt("GROUP"), Source, optPrio(additions));
  }
}