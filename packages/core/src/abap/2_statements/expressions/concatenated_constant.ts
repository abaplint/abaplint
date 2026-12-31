import {seq, regex as reg, Expression, plusPrio, altPrio} from "../combi";
import {TextElementString} from "./text_element_string";
import {IStatementRunnable} from "../statement_runnable";

export class ConcatenatedConstant extends Expression {
  public getRunnable(): IStatementRunnable {
    const str = seq(reg(/^`.*`$/), plusPrio(seq("&", reg(/^`.*`$/))));
    // a part can have a text symbol, "'first ' & 'second'(w01)"
    const charPart = altPrio(TextElementString, reg(/^'.*'$/));
    const char = seq(charPart, plusPrio(seq("&", charPart)));
    return altPrio(str, char);
  }
}