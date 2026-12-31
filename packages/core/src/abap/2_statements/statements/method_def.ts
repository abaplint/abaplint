import {Release, LanguageVersion} from "../../../version";
import {IStatement} from "./_statement";
import {seq, alt, altPrio, ver, optPrio, plus, opt, per, AlsoIn, verNotLang, tok} from "../combi";
import {MethodDefChanging, MethodDefReturning, Redefinition, MethodName, MethodDefExporting, MethodDefImporting, EventHandler, Abstract, MethodDefRaising, MethodDefExceptions, MethodParamName, NamespaceSimpleName, TypeName, EntityAssociation} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {ParenLeft, ParenRightW} from "../../1_lexer/tokens";


export class MethodDef implements IStatement {

  public getMatcher(): IStatementRunnable {

    const def = ver(Release.v740sp08, seq("DEFAULT", altPrio("FAIL", "IGNORE")), {also: AlsoIn.OpenABAP});

    const parameters = seq(optPrio(altPrio("FINAL", def, Abstract)),
                           optPrio(MethodDefImporting),
                           optPrio(MethodDefExporting),
                           optPrio(MethodDefChanging),
                           optPrio(MethodDefReturning),
                           // Old-style EXCEPTIONS blocked in KeyUser
                           optPrio(altPrio(MethodDefRaising, verNotLang(LanguageVersion.KeyUser, MethodDefExceptions))));

    const testing = seq(optPrio(Abstract), "FOR TESTING", optPrio(altPrio(MethodDefRaising, verNotLang(LanguageVersion.KeyUser, MethodDefExceptions))));

    const result = seq("RESULT", MethodParamName);
    const link = seq("LINK", MethodParamName);
    const full = seq("FULL", MethodParamName);

    const modify = alt(
      seq("FOR ACTION", TypeName, optPrio(result)),
      seq("FOR CREATE", alt(TypeName, EntityAssociation)),
      seq("FOR DELETE", TypeName),
      seq("FOR UPDATE", TypeName));

    const forRead = seq("FOR READ", alt(TypeName, EntityAssociation), optPrio(full), result, optPrio(link));
    const forfunction = seq("FOR FUNCTION", TypeName, result);

    const entityEventReference = seq("REFERENCE", tok(ParenLeft), MethodParamName, tok(ParenRightW));
    const entityEventParameter = seq(altPrio(entityEventReference, MethodParamName), "FOR", TypeName);
    const entityEvent = seq(optPrio("FINAL"),
                            "FOR ENTITY EVENT",
                            optPrio("IMPORTING"),
                            plus(entityEventParameter));

    const behavior = altPrio(
      "DDL OBJECT OPTIONS CDS SESSION CLIENT REQUIRED",  // todo, this is only from version something
      seq("TABLE FUNCTION", NamespaceSimpleName), // todo, this is only from version something
      ver(Release.v758, seq("SCALAR FUNCTION", NamespaceSimpleName), {also: AlsoIn.OpenABAP}), // CDS scalar functions, from 7.58
      seq("VALIDATE ON SAVE IMPORTING", MethodParamName, "FOR", TypeName),
      seq("MODIFY", opt("IMPORTING"), plus(seq(MethodParamName, modify))),
      seq("PRECHECK IMPORTING", MethodParamName, modify),
      seq("DETERMINATION", TypeName, "IMPORTING", MethodParamName, "FOR", TypeName),
      seq("VALIDATION", TypeName, "IMPORTING", MethodParamName, "FOR", TypeName),
      seq("NUMBERING IMPORTING", MethodParamName, modify),
      seq("READ IMPORTING", MethodParamName, altPrio(forRead, forfunction)),
      seq("FEATURES IMPORTING", MethodParamName, "REQUEST", NamespaceSimpleName, "FOR", NamespaceSimpleName, result),
      seq("BEHAVIOR IMPORTING", MethodParamName, "FOR CREATE", TypeName, MethodParamName, "FOR UPDATE", TypeName, MethodParamName, "FOR DELETE", TypeName),
      seq("BEHAVIOR IMPORTING", MethodParamName, "FOR READ", TypeName, result),
      seq("BEHAVIOR IMPORTING", MethodParamName, "FOR UPDATE", TypeName),
      seq(alt("BEHAVIOR", "LOCK"), "IMPORTING", MethodParamName, "FOR LOCK", TypeName),
      seq("DETERMINE", alt("ON MODIFY", "ON SAVE"), "IMPORTING", MethodParamName, "FOR", TypeName),
      seq("GLOBAL AUTHORIZATION IMPORTING REQUEST", MethodParamName, "FOR", TypeName, result),
      seq("GLOBAL FEATURES IMPORTING REQUEST", MethodParamName, "FOR", TypeName, result),
      seq(seq(opt("INSTANCE"), "AUTHORIZATION IMPORTING"), MethodParamName, "REQUEST", MethodParamName, "FOR", TypeName, result),
      seq("INSTANCE FEATURES IMPORTING", MethodParamName, "REQUEST", MethodParamName, "FOR", TypeName, result),
    );

// todo, this is only from version something
    // AMDP OPTIONS clause blocked in KeyUser
    const amdp = verNotLang(LanguageVersion.KeyUser, seq(
      "AMDP OPTIONS", per("READ-ONLY", seq("CDS SESSION CLIENT", alt("CURRENT", "DEPENDENT"))),
      optPrio(MethodDefImporting),
      optPrio(MethodDefExporting),
      optPrio(MethodDefRaising)));

    // FOR DDL OBJECT / FOR TABLE FUNCTION / FOR SCALAR FUNCTION blocked in KeyUser
    const regular = seq(altPrio("CLASS-METHODS", "METHODS"),
                        MethodName,
                        alt(seq(optPrio(Abstract), optPrio(def), EventHandler),
                            parameters,
                            testing,
                            verNotLang(LanguageVersion.KeyUser, seq("FOR", behavior)),
                            amdp,
                            "NOT AT END OF MODE",
                            optPrio(Redefinition)));

    // RAP event handlers are instance methods; CLASS-METHODS is not allowed.
    const ret = alt(seq("METHODS", MethodName, verNotLang(LanguageVersion.KeyUser, entityEvent)), regular);

    return ret;
  }

}
