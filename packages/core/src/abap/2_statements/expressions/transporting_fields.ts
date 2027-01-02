import {seq, opt, plus, stopBeforeAddition, altPrio, Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {Dynamic} from "./dynamic";
import {FieldSub} from "./field_sub";
import {FieldOffset} from "./field_offset";
import {FieldLength} from "./field_length";

export class TransportingFields extends Expression {
  public getRunnable(): IStatementRunnable {
    const fields = plus(seq(stopBeforeAddition("INTO"), FieldSub, opt(FieldOffset), opt(FieldLength)));
    return altPrio(Dynamic, fields);
  }
}