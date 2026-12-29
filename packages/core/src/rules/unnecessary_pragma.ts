import {Issue} from "../issue";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {StatementNode} from "../abap/nodes";
import {Comment, Empty, MacroContent} from "../abap/2_statements/statements/_statement";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {EditHelper, IEdit} from "../edit_helper";
import {Pragma} from "../abap/1_lexer/tokens";

export class UnnecessaryPragmaConf extends BasicRuleConfig {
  /** Allow NO_TEXT in global CLAS and INTF definitions,
      its added automatically by SE24 in some cases where it should not */
  public allowNoTextGlobal?: boolean = false;
}

export class UnnecessaryPragma extends ABAPRule {
  private conf = new UnnecessaryPragmaConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "unnecessary_pragma",
      title: "Unnecessary Pragma",
      shortDescription: `Finds pragmas which can be removed`,
      extendedInformation: `* NO_HANDLER with handler

* NEEDED without definition

* NO_TEXT without texts

* SUBRC_OK, or the pseudo comment "#EC CI_SUBRC, where sy-subrc is checked. The pseudo comment is
not reported before ASSERT

NO_HANDLER inside macros are not checked`,
      tags: [RuleTag.SingleFile],
      badExample: `TRY.
    ...
  CATCH zcx_abapgit_exception ##NO_HANDLER.
    RETURN. " it has a handler
ENDTRY.
MESSAGE w125(zbar) WITH c_foo INTO message ##NEEDED ##NO_TEXT.
SELECT SINGLE * FROM tadir INTO @DATA(sdfs) ##SUBRC_OK.
IF sy-subrc <> 0.
ENDIF.`,
      goodExample: `TRY.
    ...
  CATCH zcx_abapgit_exception.
    RETURN.
ENDTRY.
MESSAGE w125(zbar) WITH c_foo INTO message.
SELECT SINGLE * FROM tadir INTO @DATA(sdfs).
IF sy-subrc <> 0.
ENDIF.

DATA: BEGIN OF blah ##NEEDED,
        test1 TYPE string,
        test2 TYPE string,
      END OF blah.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: UnnecessaryPragmaConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile) {
    const issues: Issue[] = [];
    let noHandler: boolean = false;
    let globalDefinition: boolean = false;

    const statements = file.getStatements();
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      const nextStatement = statements[i + 1];

      if (statement.get() instanceof Empty
          && statement.getChildren().length === 1) {
        const tokens = statement.getTokens();
        if (tokens.length === 1
            && tokens[0] instanceof Pragma) {
          const message = "Pragma without a statement can be removed";
          const fix = EditHelper.deleteToken(file, tokens[0]);
          issues.push(Issue.atToken(file, tokens[0], message, this.getMetadata().key, this.conf.severity, fix));
          continue;
        }
      }

      if (statement.get() instanceof Statements.EndTry) {
        noHandler = false;
      } else if (statement.get() instanceof Statements.ClassDefinition
          || statement.get() instanceof Statements.Interface) {
        if (statement.findDirectExpression(Expressions.ClassGlobal)) {
          globalDefinition = true;
        }
      } else if (statement.get() instanceof Statements.EndClass
          || statement.get() instanceof Statements.EndInterface) {
        globalDefinition = false;
      } else if (statement.get() instanceof Comment) {
        continue;
      } else if (noHandler === true && !(statement.get() instanceof Statements.Catch)) {
        const message = "NO_HANDLER pragma or pseudo comment can be removed";
        const issue = Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity);
        issues.push(issue);
        noHandler = false;
      } else {
        noHandler = this.containsNoHandler(statement, statements[i + 1]);
      }

      if (this.getConfig().allowNoTextGlobal === true && globalDefinition === true) {
        // skip
      } else {
        issues.push(...this.checkText(statement, file));
      }

      issues.push(...this.checkNeeded(statement, file));

      if (globalDefinition === false) {
        issues.push(...this.checkSubrc(statement, nextStatement, file));
        issues.push(...this.checkSubrcComment(statements, i, file));
      }
    }

    return issues;
  }

  private checkText(statement: StatementNode, file: ABAPFile): Issue[] {
    const p = statement.getPragmas().find(t => t.getStr().toUpperCase() === "##NO_TEXT");
    if (p === undefined) {
      return [];
    }

    if (statement.findFirstExpression(Expressions.ConstantString) === undefined
        && statement.findFirstExpression(Expressions.StringTemplate) === undefined) {
      const message = "There is no text, NO_TEXT can be removed";
      const fix = EditHelper.deleteToken(file, p);
      return [Issue.atToken(file, p, message, this.getMetadata().key, this.getConfig().severity, fix)];
    }

    return [];
  }

  private checkSubrc(statement: StatementNode, next: StatementNode, file: ABAPFile): Issue[] {
    const p = statement.getPragmas().find(t => t.getStr().toUpperCase() === "##SUBRC_OK");
    if (p === undefined) {
      return [];
    }

    if (next?.findAllExpressions(Expressions.FieldChain).some(f => f.concatTokens().toUpperCase() === "SY-SUBRC")) {
      const message = "SUBRC_OK can be removed as sy-subrc is checked";
      const fix = EditHelper.deleteToken(file, p);
      return [Issue.atToken(file, p, message, this.getMetadata().key, this.getConfig().severity, fix)];
    }

    return [];
  }

  /** the pseudo comment after the statement, and the next statement checks sy-subrc, other than with ASSERT */
  private checkSubrcComment(statements: readonly StatementNode[], index: number, file: ABAPFile): Issue[] {
    const statement = statements[index];
    const comment = statements[index + 1];
    if (!(comment?.get() instanceof Comment)
        || statement.get() instanceof MacroContent
        || statement.get() instanceof Empty
        || comment.getFirstToken().getRow() !== statement.getLastToken().getRow()) {
      return [];
    }

    const token = comment.getFirstToken();
    const found = token.getStr().match(/"#EC\s+CI_SUBRC(?!\w)/i);
    if (found?.index === undefined) {
      return [];
    }

    const next = statements.slice(index + 2).find(s => !(s.get() instanceof Comment));
    if (next === undefined || next.get() instanceof Statements.Assert || next.concatTokens().toUpperCase().includes(" SY-SUBRC") === false) {
      return [];
    }

    const message = "Pseudo comment CI_SUBRC can be removed as sy-subrc is checked";
    const before = token.getStr().substring(0, found.index).trimEnd();
    const after = token.getStr().substring(found.index + found[0].length).trimStart();
    let fix: IEdit | undefined = undefined;
    if (before === "" && after === "") {
      fix = EditHelper.deleteRange(file, statement.getLastToken().getEnd(), token.getEnd());
    } else if (after === "" || after.startsWith(`"`)) {
      // keep the other comments of the line, but a text that is only a comment because of the removed part has no fix
      fix = EditHelper.replaceToken(file, token, (before + " " + after).trim());
    }
    return [Issue.atToken(file, token, message, this.getMetadata().key, this.getConfig().severity, fix)];
  }

  private checkNeeded(statement: StatementNode, file: ABAPFile): Issue[] {
    const p = statement.getPragmas().find(t => t.getStr().toUpperCase() === "##NEEDED");
    if (p === undefined) {
      return [];
    }

    if (statement.findFirstExpression(Expressions.InlineData) === undefined
        && !(statement.get() instanceof Statements.Parameter)
        && !(statement.get() instanceof Statements.Data)
        && !(statement.get() instanceof Statements.DataBegin)
        && !(statement.get() instanceof Statements.ClassData)
        && !(statement.get() instanceof Statements.ClassDataBegin)
        && !(statement.get() instanceof Statements.Type)
        && !(statement.get() instanceof Statements.Form)
        && !(statement.get() instanceof Statements.Tables)
        && !(statement.get() instanceof Statements.TypeBegin)
        && !(statement.get() instanceof Statements.Constant)
        && !(statement.get() instanceof Statements.ConstantBegin)
        && !(statement.get() instanceof Statements.TypeEnum)
        && !(statement.get() instanceof Statements.TypeEnumBegin)
        && !(statement.get() instanceof Statements.MethodImplementation)
        && !(statement.get() instanceof Statements.MethodDef)
        && statement.findFirstExpression(Expressions.InlineFS) === undefined) {
      const message = "There is no data definition, NEEDED can be removed";
      const fix = EditHelper.deleteToken(file, p);
      return [Issue.atToken(file, p, message, this.getMetadata().key, this.getConfig().severity, fix)];
    }

    return [];
  }

  private containsNoHandler(statement: StatementNode, next: StatementNode | undefined): boolean {
    for (const t of statement.getPragmas()) {
      if (t.getStr().toUpperCase() === "##NO_HANDLER") {
        return true;
      }
    }

    if (next
        && next.get() instanceof Comment
        && !(statement.get() instanceof MacroContent)
        && next.concatTokens().toUpperCase().includes("#EC NO_HANDLER")) {
      return true;
    }
    return false;
  }

}
