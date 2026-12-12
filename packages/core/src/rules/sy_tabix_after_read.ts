import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPRule} from "./_abap_rule";
import {IRuleMetadata, RuleTag} from "./_irule";
import {StatementNode} from "../abap/nodes/statement_node";
import {Comment, MacroCall, Unknown} from "../abap/2_statements/statements/_statement";
import {ABAPFile} from "../abap/abap_file";
import {BuiltIn} from "../abap/5_syntax/_builtin";
import {endsLoop, findClosing, isProcedureBoundary, startsLoop} from "./_statement_blocks";

const SY_TABIX = /(^|[^\w-])SY-TABIX($|[^\w-])/;
const SY_SUBRC = /(^|[^\w-])SY-SUBRC($|[^\w-])/;

export class SyTabixAfterReadConf extends BasicRuleConfig {
}

export class SyTabixAfterRead extends ABAPRule {
  private conf = new SyTabixAfterReadConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "sy_tabix_after_read",
      title: "sy-tabix read after READ TABLE without a sy-subrc check",
      shortDescription: `Reports a read of sy-tabix after READ TABLE when sy-subrc is not checked in between`,
      extendedInformation: `When READ TABLE finds no row, sy-subrc is 4 or 8 and sy-tabix is not the index of a row: it is the
position where the row would be inserted, or it keeps the value of an earlier statement. Code that
takes sy-tabix as the row index, or compares it with 0 to mean "not found", then acts on another row.

Reported: the first statement after READ TABLE that reads sy-tabix, when no statement in between
mentions sy-subrc, and none checks the target of the READ with IS ASSIGNED, IS BOUND or IS INITIAL.
The statements are followed in order, into IF and CASE blocks and out of them; ELSE, ELSEIF, WHEN,
CATCH and CLEANUP branches of the block the READ is in are skipped.

Not reported:
* READ TABLE ... BINARY SEARCH, where sy-tabix is the insert position by definition
* INSERT ... INDEX sy-tabix, the insert idiom after a READ on a sorted table
* a read of sy-tabix after a statement that changes sy-tabix or may change it: another READ TABLE, a loop
  or its end, APPEND, INSERT, MODIFY, DELETE, COLLECT or DESCRIBE of an internal table, a method,
  function module or subroutine call
* a read after RETURN, EXIT, CONTINUE, CHECK or RAISE, and after the end of the method, form or function module

The type of the table is not known to the rule: the insert idiom on a sorted table with sy-tabix
first copied to a variable is reported, use INSERT ... INDEX sy-tabix or BINARY SEARCH there.`,
      tags: [RuleTag.SingleFile],
      badExample: `READ TABLE lt_rows WITH KEY selected = abap_true TRANSPORTING NO FIELDS.
lv_index = sy-tabix.`,
      goodExample: `READ TABLE lt_rows WITH KEY selected = abap_true TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  lv_index = sy-tabix.
ENDIF.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: SyTabixAfterReadConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const statements = file.getStatements();

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (!(statement.get() instanceof Statements.ReadTable)
          || statement.concatTokens().toUpperCase().includes(" BINARY SEARCH")) {
        continue;
      }

      const found = this.findTabixRead(i, statements);
      if (found !== undefined) {
        const message = "sy-tabix read after READ TABLE without a sy-subrc check, it is no row index when nothing was found";
        issues.push(Issue.atStatement(file, found, message, this.getMetadata().key, this.conf.severity));
      }
    }

    return issues;
  }

////////////////

  /** the first statement after the READ TABLE that reads sy-tabix, undefined if sy-subrc or the target is checked first */
  private findTabixRead(index: number, statements: readonly StatementNode[]): StatementNode | undefined {
    const target = this.targetName(statements[index]);

    for (let i = index + 1; i < statements.length; i++) {
      const statement = statements[i];
      const get = statement.get();
      const concat = statement.concatTokens().toUpperCase();

      if (get instanceof Comment) {
        continue;
      } else if (get instanceof Unknown || get instanceof MacroCall) {
        return undefined;
      } else if (SY_SUBRC.test(concat)) {
        return undefined;
      } else if (target !== undefined && this.checksTarget(concat, target)) {
        return undefined;
      } else if (get instanceof Statements.Else
          || get instanceof Statements.ElseIf) {
        // the other branches are not run after the READ, continue after ENDIF
        i = findClosing(i, statements, [Statements.If], Statements.EndIf, true) ?? statements.length;
        continue;
      } else if (get instanceof Statements.When
          || get instanceof Statements.WhenOthers
          || get instanceof Statements.WhenType) {
        i = findClosing(i, statements, [Statements.Case, Statements.CaseType], Statements.EndCase, true) ?? statements.length;
        continue;
      } else if (get instanceof Statements.Catch
          || get instanceof Statements.Cleanup) {
        i = findClosing(i, statements, [Statements.Try], Statements.EndTry, true) ?? statements.length;
        continue;
      } else if (SY_TABIX.test(concat) && this.writesTabix(statement) === false) {
        // the statement reads the value of the READ before it changes sy-tabix itself
        return this.isAllowedRead(statement) ? undefined : statement;
      } else if (this.endsTracking(statement)) {
        return undefined;
      }
    }
    return undefined;
  }

  /** the name of the work area, field symbol or reference of the READ, upper case, undefined for TRANSPORTING NO FIELDS */
  private targetName(statement: StatementNode): string | undefined {
    const target = statement.findDirectExpression(Expressions.ReadTableTarget);
    const node = target?.findDirectExpression(Expressions.FSTarget) || target?.findDirectExpression(Expressions.Target);
    if (node === undefined) {
      return undefined;
    }
    const concat = node.concatTokens().toUpperCase().replace(/\s/g, "");
    const inline = concat.match(/^(?:DATA|FINAL|FIELD-SYMBOL)\((.+)\)$/);
    return inline ? inline[1] : concat;
  }

  private checksTarget(concat: string, target: string): boolean {
    const escaped = target.replace(/[.*+?^${}()|[\]\\<>-]/g, "\\$&");
    return new RegExp("(^|[^\\w-])" + escaped + " IS (NOT )?(ASSIGNED|BOUND|INITIAL)").test(concat);
  }

  /** statements after which sy-tabix may hold another value, or which leave the path */
  private endsTracking(statement: StatementNode): boolean {
    const get = statement.get();
    if (isProcedureBoundary(statement) || startsLoop(statement) || endsLoop(statement)) {
      return true;
    }
    if (get instanceof Statements.ReadTable
        || get instanceof Statements.Append
        || get instanceof Statements.InsertInternal
        || get instanceof Statements.ModifyInternal
        || get instanceof Statements.DeleteInternal
        || get instanceof Statements.Collect
        || get instanceof Statements.Describe
        || get instanceof Statements.Call
        || get instanceof Statements.CallFunction
        || get instanceof Statements.Perform
        || get instanceof Statements.Return
        || get instanceof Statements.Exit
        || get instanceof Statements.Continue
        || get instanceof Statements.Check
        || get instanceof Statements.Raise) {
      return true;
    }
    return this.writesTabix(statement) || this.callsMethod(statement);
  }

  /** an assignment to sy-tabix */
  private writesTabix(statement: StatementNode): boolean {
    return statement.get() instanceof Statements.Move
      && statement.findDirectExpression(Expressions.Target)?.concatTokens().toUpperCase() === "SY-TABIX";
  }

  /** a call of a method that is not a built-in function, the method may change sy-tabix */
  private callsMethod(statement: StatementNode): boolean {
    for (const call of statement.findAllExpressionsRecursive(Expressions.MethodCall)) {
      const name = call.findDirectExpression(Expressions.MethodName)?.concatTokens();
      if (BuiltIn.searchBuiltin(name?.toUpperCase()) === undefined) {
        return true;
      }
    }
    return statement.findFirstExpression(Expressions.NewObject) !== undefined;
  }

  private isAllowedRead(statement: StatementNode): boolean {
    return statement.get() instanceof Statements.InsertInternal;
  }

}
