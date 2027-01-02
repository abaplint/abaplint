import * as Statements from "../../2_statements/statements";
import {IStructure} from "./_structure";
import {star, sta, beginEnd, sub} from "./_combi";
import {IBeginEndRunnable} from "./_structure_runnable";
import {Body} from ".";

export class LoopExtract implements IStructure {

  public getMatcher(): IBeginEndRunnable {
    return beginEnd(sta(Statements.LoopExtract),
                    star(sub(Body)),
                    sta(Statements.EndLoop));
  }

}