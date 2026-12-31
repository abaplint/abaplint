import {seq, altPrio, tok, Expression, star} from "../combi";
import {AttributeName, ClassName, ComponentName, Dereference, SourceField, SourceFieldSymbol} from ".";
import {StaticArrow, Dash, InstanceArrow} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

/** The data object behind INCLUDE STRUCTURE, table expressions and method calls are not possible */
export class IncludeStructureName extends Expression {
  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);

    const chain = star(altPrio(Dereference, attr, comp));

    const clas = seq(ClassName, tok(StaticArrow), AttributeName);
    const start = altPrio(clas, SourceField, SourceFieldSymbol);

    return seq(start, chain);
  }
}
