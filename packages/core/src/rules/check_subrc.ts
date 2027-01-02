import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPRule} from "./_abap_rule";
import {IRuleMetadata, RuleTag} from "./_irule";
import {StatementNode} from "../abap/nodes/statement_node";
import {Comment} from "../abap/2_statements/statements/_statement";
import {ABAPFile} from "../abap/abap_file";
import {EditHelper} from "../edit_helper";
import {findClosing, innermostLoop} from "./_statement_blocks";

export class CheckSubrcConf extends BasicRuleConfig {
  public openDataset: boolean = true;
  public authorityCheck: boolean = true;
  public selectSingle: boolean = true;
  public selectTable: boolean = true;
  /** Allow SELECT SINGLE and SELECT INTO TABLE when execution continues at ENDMETHOD */
  public allowSelectAtMethodEnd: boolean = false;
  public updateDatabase: boolean = true;
  public insertDatabase: boolean = true;
  public modifyDatabase: boolean = true;
  public deleteDatabase: boolean = true;
  public readTable: boolean = true;
  public assign: boolean = true;
  public find: boolean = true;
  /** CALL FUNCTION with EXCEPTIONS, unless every exception is mapped to 0 */
  public callFunction: boolean = true;
  /** Method call with EXCEPTIONS, unless every exception is mapped to 0 */
  public callMethod: boolean = true;
}

export class CheckSubrc extends ABAPRule {
  private conf = new CheckSubrcConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "check_subrc",
      title: "Check sy-subrc",
      shortDescription: `Check sy-subrc`,
      extendedInformation: `Pseudo comment "#EC CI_SUBRC can be added to suppress findings

If sy-dbcnt is checked after database statements, it is considered okay.

INSERT dbtab FROM TABLE itab is not checked unless it has ACCEPTING DUPLICATE KEYS: without it a duplicate key raises
CX_SY_OPEN_SQL_DB instead of setting sy-subrc, so a check of sy-subrc after it cannot fail.

"SELECT SINGLE @abap_true FROM " is considered as an existence check, also "SELECT COUNT( * )" is considered okay

If IS ASSIGNED is checked after assigning, it is considered okay.

FIND statement with MATCH COUNT is considered okay if subrc is not checked

CALL FUNCTION and method calls are checked if they have an EXCEPTIONS addition that maps an exception to a value other than 0,
including CALL FUNCTION DESTINATION and STARTING NEW TASK. Not checked: calls without EXCEPTIONS, calls where every exception
is mapped to 0, EXCEPTION-TABLE, CALL FUNCTION IN UPDATE TASK and IN BACKGROUND.
For CALL FUNCTION the pragma ##FM_SUBRC_OK is also accepted.

A call of a method with SUBRC in its name, like check_subrc( ), is considered a check.

After ELSE, ELSEIF, WHEN, CATCH and CLEANUP the check continues after the end of the block, as these branches are not run
after the statement`,
      tags: [RuleTag.SingleFile, RuleTag.Quickfix],
      pseudoComment: "EC CI_SUBRC",
      pragma: "##SUBRC_OK",
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: CheckSubrcConf) {
    this.conf = conf;
  }

  /** "fix" if the statement sets sy-subrc which is not checked afterwards, "noFix" if it is also not to be
   * ignored with a pragma, which does not make sense for OPEN DATASET and AUTHORITY-CHECK */
  private uncheckedKind(statement: StatementNode, index: number, statements: readonly StatementNode[]): "fix" | "noFix" | undefined {
    const config = this.getConfig();
    const get = statement.get();
    const concat = get instanceof Statements.Select ? statement.concatTokens().toUpperCase() : "";
    let relevant: boolean;
    let fix = true;
    // sy-dbcnt can be checked instead
    let dbcnt = false;
    if (get instanceof Statements.OpenDataset) {
      relevant = config.openDataset === true;
      fix = false;
    } else if (get instanceof Statements.AuthorityCheck) {
      relevant = config.authorityCheck === true;
      fix = false;
    } else if (get instanceof Statements.Select && concat.startsWith("SELECT SINGLE ")) {
      relevant = config.selectSingle === true && concat.startsWith("SELECT SINGLE @ABAP_TRUE FROM ") === false;
      dbcnt = true;
    } else if (get instanceof Statements.Select) {
      relevant = config.selectTable === true
        && concat.startsWith("SELECT COUNT( * ) ") === false
        && concat.startsWith("SELECT COUNT(*) ") === false;
      dbcnt = true;
    } else if (get instanceof Statements.UpdateDatabase) {
      relevant = config.updateDatabase === true;
      dbcnt = true;
    } else if (get instanceof Statements.DeleteDatabase) {
      relevant = config.deleteDatabase === true;
      dbcnt = true;
    } else if (get instanceof Statements.InsertDatabase) {
      relevant = config.insertDatabase === true && this.isInsertFromTable(statement) === false;
      dbcnt = true;
    } else if (get instanceof Statements.ModifyDatabase) {
      relevant = config.modifyDatabase === true;
      dbcnt = true;
    } else if (get instanceof Statements.ReadTable) {
      relevant = config.readTable === true;
    } else if (get instanceof Statements.Assign) {
      relevant = config.assign === true && this.isSimpleAssign(statement) === false;
    } else if (get instanceof Statements.Find) {
      relevant = config.find === true && this.isExemptedFind(statement) === false;
    } else if (get instanceof Statements.CallFunction) {
      relevant = config.callFunction === true
        && statement.getPragmas().some(t => t.getStr().toUpperCase() === "##FM_SUBRC_OK") === false
        && this.isUpdateOrBackgroundTask(statement) === false
        && this.mapsExceptionToNonZero(statement) === true;
    } else if (get instanceof Statements.Call) {
      relevant = config.callMethod === true && this.mapsExceptionToNonZero(statement) === true;
    } else {
      return undefined;
    }

    if (relevant === false
        || this.isChecked(index, statements) === true
        || (dbcnt === true && this.checksDbcnt(index, statements) === true)) {
      return undefined;
    }
    return fix ? "fix" : "noFix";
  }

  private buildFix(file: ABAPFile, statement: StatementNode) {
    return {
      description: "Add ##SUBRC_OK",
      edit: EditHelper.insertAt(file, statement.getLastToken().getStart(), " ##SUBRC_OK"),
    };
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const statements = file.getStatements();
    const message = "Check sy-subrc";

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];

      if (statement.getPragmas().some(t => t.getStr() === this.getMetadata().pragma)) {
        continue;
      }

      const unchecked = this.uncheckedKind(statement, i, statements);
      if (unchecked === undefined) {
        continue;
      }
      const fix = unchecked === "fix" ? [this.buildFix(file, statement)] : undefined;
      issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity, undefined, fix));
    }

    return issues;
  }

////////////////

  /** INSERT dbtab FROM TABLE itab without ACCEPTING DUPLICATE KEYS raises CX_SY_OPEN_SQL_DB on a duplicate key
   * instead of setting sy-subrc 4, so a check of sy-subrc after it cannot fail */
  private isInsertFromTable(statement: StatementNode): boolean {
    return statement.findDirectTokenByText("TABLE") !== undefined
      && statement.findDirectTokenByText("ACCEPTING") === undefined;
  }

  private isSimpleAssign(statement: StatementNode): boolean {
    if (statement.getChildren().length === 5) {
      const source = statement.findDirectExpression(Expressions.AssignSource);
      if (source?.getChildren().length === 1
          && source.findDirectExpression(Expressions.Source) !== undefined) {
        return true;
      }
    }
    return false;
  }

  /** true if the EXCEPTIONS addition maps an exception to a value other than 0, then the call sets sy-subrc */
  private mapsExceptionToNonZero(statement: StatementNode): boolean {
    for (const list of statement.findAllExpressions(Expressions.ParameterListExceptions)) {
      for (const exception of list.findDirectExpressions(Expressions.ParameterException)) {
        const value = exception.findDirectExpression(Expressions.Integer);
        if (value === undefined || parseInt(value.concatTokens().replace(/\s/g, ""), 10) !== 0) {
          return true;
        }
      }
    }
    return false;
  }

  private isUpdateOrBackgroundTask(statement: StatementNode): boolean {
    return statement.findDirectTokenByText("UPDATE") !== undefined || statement.findDirectTokenByText("BACKGROUND") !== undefined;
  }

  private isExemptedFind(s: StatementNode): boolean {
// see https://github.com/abaplint/abaplint/issues/2130
    return s.concatTokens().toUpperCase().includes(" MATCH COUNT ") === true;
  }

  private checksDbcnt(index: number, statements: readonly StatementNode[]): boolean {
    for (let i = index + 1; i < statements.length; i++) {
      const statement = statements[i];
      const concat = statement.concatTokens().toUpperCase();
      if (statement.get() instanceof Comment) {
        continue;
      } else if (statement.get() instanceof Statements.EndIf
          || statement.get() instanceof Statements.EndTestSeam) {
        continue;
      } else {
        return concat.includes("SY-DBCNT");
      }
    }
    return false;
  }

  /** a method call like check_subrc( ), the method reads sy-subrc */
  private callsSubrcMethod(statement: StatementNode): boolean {
    return statement.get() instanceof Statements.Call
      && statement.findAllExpressions(Expressions.MethodName).some(m => m.concatTokens().toUpperCase().includes("SUBRC"));
  }

  private isChecked(index: number, statements: readonly StatementNode[]): boolean {
    let assigned: string | undefined = undefined;
    let assignedn: string | undefined = undefined;
    const checkTabix = statements[index].get() instanceof Statements.ReadTable;

    if (statements[index].get() instanceof Statements.Assign
        || statements[index].get() instanceof Statements.ReadTable) {
      const fs = statements[index].findFirstExpression(Expressions.FSTarget
      )?.findFirstExpression(Expressions.FieldSymbol)?.getFirstToken().getStr();
      assigned = fs?.toUpperCase() + " IS ASSIGNED";
      assignedn = fs?.toUpperCase() + " IS NOT ASSIGNED";
    }

    for (let i = index + 1; i < statements.length; i++) {
      const statement = statements[i];
      const concat = statement.concatTokens().toUpperCase();
      if (statement.get() instanceof Comment) {
        if (concat.includes("" + this.getMetadata().pseudoComment)) {
          return true;
        }
      } else if (statement.get() instanceof Statements.EndIf
          || statement.get() instanceof Statements.EndCase
          || statement.get() instanceof Statements.EndTry
          || statement.get() instanceof Statements.EndTestSeam) {
        continue;
      } else if (statement.get() instanceof Statements.Else
          || statement.get() instanceof Statements.ElseIf) {
// the other branches are not run after this one, continue after ENDIF
        i = findClosing(i, statements, [Statements.If], Statements.EndIf, false) ?? statements.length;
      } else if (statement.get() instanceof Statements.When
          || statement.get() instanceof Statements.WhenOthers
          || statement.get() instanceof Statements.WhenType) {
        i = findClosing(i, statements, [Statements.Case, Statements.CaseType], Statements.EndCase, false) ?? statements.length;
      } else if (statement.get() instanceof Statements.Catch
          || statement.get() instanceof Statements.Cleanup) {
        i = findClosing(i, statements, [Statements.Try], Statements.EndTry, false) ?? statements.length;
      } else if (statement.get() instanceof Statements.EndMethod) {
        return this.conf.allowSelectAtMethodEnd === true && statements[index].get() instanceof Statements.Select;
      } else if (statement.get() instanceof Statements.EndWhile) {
        const loopStart = innermostLoop(i, statements);
        const loopStatement = loopStart !== undefined ? statements[loopStart] : undefined;
        return loopStatement !== undefined
          && loopStatement.get() instanceof Statements.While
          && this.statementChecksSubrc(loopStatement, assigned, assignedn, checkTabix);
      } else {
        return this.statementChecksSubrc(statement, assigned, assignedn, checkTabix);
      }
    }
    return false;
  }

  private statementChecksSubrc(
    statement: StatementNode,
    assigned: string | undefined,
    assignedn: string | undefined,
    checkTabix: boolean,
  ): boolean {
    const concat = statement.concatTokens().toUpperCase();
    if (assigned && concat.includes(assigned)) {
      return true;
    }
    if (assignedn && concat.includes(assignedn)) {
      return true;
    }
    return concat.includes(" SY-SUBRC")
      || (checkTabix && concat.includes(" SY-TABIX"))
      || concat.includes("CL_ABAP_UNIT_ASSERT=>ASSERT_SUBRC")
      || this.callsSubrcMethod(statement);
  }
}