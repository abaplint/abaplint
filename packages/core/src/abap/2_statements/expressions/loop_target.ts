import {seq, alt, opt, optPrio, ver, Expression, AlsoIn} from "../combi";
import {Release} from "../../../version";
import {FSTarget, Target} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class LoopTarget extends Expression {

  public getRunnable(): IStatementRunnable {

    const into = seq(opt("REFERENCE"), "INTO", Target);

    const elseUnassign = ver(Release.v757, "ELSE UNASSIGN", {also: AlsoIn.OpenABAP});

    const assigning = seq("ASSIGNING", FSTarget, optPrio("CASTING"), optPrio(elseUnassign));

    const target = alt(seq(into, optPrio("CASTING")),
                       assigning,
                       "TRANSPORTING NO FIELDS");

    return target;
  }

}