import * as Statements from "../../2_statements/statements";
import {IStructure} from "./_structure";
import {opt, sta, beginEnd, sub} from "./_combi";
import {IBeginEndRunnable} from "./_structure_runnable";
import {Body} from "./body";

export class Provide implements IStructure {

  public getMatcher(): IBeginEndRunnable {
    return beginEnd(sta(Statements.Provide),
                    opt(sub(Body)),
                    sta(Statements.EndProvide));
  }

}