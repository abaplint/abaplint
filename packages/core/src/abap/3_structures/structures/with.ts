import * as Statements from "../../2_statements/statements";
import {IStructure} from "./_structure";
import {opt, sta, beginEnd, sub} from "./_combi";
import {Body} from "./body";
import {IBeginEndRunnable} from "./_structure_runnable";

export class With implements IStructure {

  public getMatcher(): IBeginEndRunnable {
    return beginEnd(sta(Statements.WithLoop),
                    opt(sub(Body)),
                    sta(Statements.EndWith));
  }

}