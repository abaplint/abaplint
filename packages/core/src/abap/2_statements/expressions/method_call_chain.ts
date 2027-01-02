import {seq, tok, star, Expression, optPrio, altPrio, plusPrio, ver} from "../combi";
import {InstanceArrow, StaticArrow, Dash} from "../../1_lexer/tokens";
import {ClassName, NewObject, ComponentName, FieldChain, MethodCall, Cast, AttributeName, Dereference} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class MethodCallChain extends Expression {
  private readonly dereferencedCast: boolean;

  // dereferencedCast: only matches a method call behind the "->*" of a CAST, "CAST ty( ref )->*-oref->method( )"
  public constructor(dereferencedCast = false) {
    super();
    this.dereferencedCast = dereferencedCast;
  }

  public getRunnable(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);

    const call = seq(tok(InstanceArrow), MethodCall);

// below v756 "->*" directly after a functional method call is a syntax error, CAST can be dereferenced
    const after = star(seq(star(altPrio(attr, comp, ver(Release.v756, Dereference))), call));
    const fieldsAfterCast = star(altPrio(attr, comp, Dereference));
    const afterCast = star(seq(fieldsAfterCast, call));

    if (this.dereferencedCast === true) {
      return seq(Cast, plusPrio(Dereference), fieldsAfterCast, call, afterCast);
    }

    const localVariable = seq(FieldChain, tok(InstanceArrow));
    const staticClass = seq(ClassName, tok(StaticArrow));

    const ret = altPrio(seq(altPrio(seq(optPrio(altPrio(localVariable, staticClass)), MethodCall),
                                    NewObject),
                            after),
                        seq(Cast, afterCast));

    return ret;
  }
}