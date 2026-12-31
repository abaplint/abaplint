import {IStatement} from "./_statement";
import {seq, optPrio, altPrio, per, ver, verNotLang, AlsoIn} from "../combi";
import {Target, ParameterListS, ParameterListExceptions, Source, ClassName, Dynamic} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {LanguageVersion, Release} from "../../../version";

export class CreateObject implements IStatement {

  public getMatcher(): IStatementRunnable {
    const exporting = seq("EXPORTING", ParameterListS);
    const exceptions = seq("EXCEPTIONS", ParameterListExceptions);
    const ptable = seq("PARAMETER-TABLE", Source);
    const etable = seq("EXCEPTION-TABLE", Source);
    const area = seq("AREA HANDLE", Source);
    const type = seq("TYPE", altPrio(ClassName, Dynamic));

    // creates a RAP handler class in a unit test of the behavior implementation
    const testing = ver(Release.v756, "FOR TESTING", {also: AlsoIn.OpenABAP});

    const additions = seq(optPrio(per(type, verNotLang(LanguageVersion.Cloud, area))),
                          optPrio(altPrio(exporting, ptable)),
                          optPrio(altPrio(exceptions, etable)));

    const ret = seq("CREATE OBJECT", Target, altPrio(testing, additions));

    return verNotLang(LanguageVersion.KeyUser, ret);
  }

}
