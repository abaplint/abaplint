import {IStatement} from "./_statement";
import {seq, altPrio, optPrio, ver, verNotLang, AlsoIn} from "../combi";
import {ClassName} from "../expressions";
import {LanguageVersion, Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ClassDeferred implements IStatement {

  public getMatcher(): IStatementRunnable {
    // names the test class which is a friend of a RAP handler class
    const testing = ver(Release.v756, "FOR TESTING", {also: AlsoIn.OpenABAP});

    return verNotLang(LanguageVersion.KeyUser,
                      seq("CLASS", ClassName, "DEFINITION DEFERRED", optPrio(altPrio("PUBLIC", testing))));
  }

}