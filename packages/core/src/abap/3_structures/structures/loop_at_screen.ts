import * as Statements from "../../2_statements/statements";
import {IStructure} from "./_structure";
import {sta, beginEnd, sub, opt} from "./_combi";
import {IBeginEndRunnable} from "./_structure_runnable";
import {Body} from ".";

export class LoopAtScreen implements IStructure {

  public getMatcher(): IBeginEndRunnable {
    return beginEnd(sta(Statements.LoopAtScreen),
                    opt(sub(Body)),
                    sta(Statements.EndLoop));
  }

}