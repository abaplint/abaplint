import {IStatement} from "./_statement";
import {seq, alt, opt, per, optPrio} from "../combi";
import {Type, Value, Length, Decimals, ConstantFieldLength, DefinitionName, TypeTable} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class Constant implements IStatement {

  public getMatcher(): IStatementRunnable {
    const simple = seq(opt(ConstantFieldLength), per(Type, Value, Decimals, Length));

    // "VALUE IS INITIAL" is part of some of the variants of TypeTable
    const table = seq(TypeTable, optPrio("VALUE IS INITIAL"));

    const def = seq(DefinitionName, alt(simple, table));

    const ret = seq(alt("CONSTANT", "CONSTANTS"), def, optPrio("%_PREDEFINED"));

    return ret;
  }

}