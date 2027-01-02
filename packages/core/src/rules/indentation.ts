import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {IObject} from "../objects/_iobject";
import {Class} from "../objects";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IIndentationOptions} from "../pretty_printer/indentation_options";
import {Indent} from "../pretty_printer/indent";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {IRuleMetadata, RuleTag} from "./_irule";
import {DDIC} from "../ddic";
import {Position} from "../position";
import {VirtualPosition} from "../virtual_position";
import {EditHelper} from "../edit_helper";
import {getCachedRawRows} from "../files/raw_rows_cache";
import {mergeEdits} from "./_procedure_analysis";
import {ABAPFile} from "../abap/abap_file";
import {StatementNode} from "../abap/nodes";
import {Comment, NativeSQL} from "../abap/2_statements/statements/_statement";

export class IndentationConf extends BasicRuleConfig {
  /** Ignore global exception classes */
  public ignoreExceptions: boolean = true;
  /** Align TRY CATCH, TRY and CATCH should have the same indentation */
  public alignTryCatch: boolean = false;
  /** Add indentation for SELECTION SCREEN BLOCK, standard pretty printer indents this from 754 */
  public selectionScreenBlockIndentation: boolean = false;
  public globalClassSkipFirst: boolean = false;
  public ignoreGlobalClassDefinition: boolean = false;
  public ignoreGlobalInterface: boolean = false;
  /** Indent comments starting with a quotation mark, on a line of their own, with the block they are in.
   * In front of eg. ELSE or ENDIF, the indentation of that statement is also accepted */
  public indentComments: boolean = false;
  public maxIssuesPerFile: number | undefined = 10;
}

export class Indentation extends ABAPRule {
  private conf = new IndentationConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "indentation",
      title: "Indentation",
      shortDescription: `Checks indentation`,
      tags: [RuleTag.Whitespace, RuleTag.Quickfix, RuleTag.SingleFile],
      badExample: `CLASS lcl DEFINITION.
PRIVATE SECTION.
METHODS constructor.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
METHOD constructor.
ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS lcl DEFINITION.
  PRIVATE SECTION.
    METHODS constructor.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: IndentationConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: IObject) {
    let max = this.getConfig().maxIssuesPerFile;
    if (max === undefined || max < 1) {
      max = 10;
    }

    let skip = false;

    if (file.getStructure() === undefined) {
      return []; // syntax error in file
    }

    if (obj instanceof Class) {
      const definition = obj.getClassDefinition();
      const ddic = new DDIC(this.reg);
      if (definition === undefined) {
        return [];
      } else if (this.conf.ignoreExceptions && ddic.isException(definition, obj)) {
        return [];
      }
    }

    const indentOpts: IIndentationOptions = {
      selectionScreenBlockIndentation: this.conf?.selectionScreenBlockIndentation,
      alignTryCatch: this.conf?.alignTryCatch,
      globalClassSkipFirst: this.conf.globalClassSkipFirst,
      indentComments: this.conf.indentComments,
    };

    const expected = new Indent(indentOpts).getExpectedIndents(file);
    const ret: Issue[] = [];
    let previous: StatementNode | undefined = undefined;

    const statements = file.getStatements();
    for (const [index, statement] of statements.entries()) {
      const position = statement.getFirstToken().getStart();
      if (position instanceof VirtualPosition) {
        continue;
      }

      const indent = expected.shift();

      if (this.conf.ignoreGlobalClassDefinition) {
        if (statement.get() instanceof Statements.ClassDefinition
          && statement.findFirstExpression(Expressions.ClassGlobal)) {
          skip = true;
          continue;
        } else if (skip === true && statement.get() instanceof Statements.EndClass) {
          skip = false;
          continue;
        } else if (skip === true) {
          continue;
        }
      }

      if (this.conf.ignoreGlobalInterface) {
        if (statement.get() instanceof Statements.Interface
          && statement.findFirstExpression(Expressions.ClassGlobal)) {
          skip = true;
          continue;
        } else if (skip === true && statement.get() instanceof Statements.EndInterface) {
          skip = false;
          continue;
        } else if (skip === true) {
          continue;
        }
      }

      if (statement.get() instanceof NativeSQL) {
        continue;
      } else if (statement.get() instanceof Comment) {
        const issue = this.checkComment(file, position.getRow(), indent);
        if (issue) {
          ret.push(issue);
          if (ret.length >= max) {
            break;
          }
        }
        continue;
      }

      // only apply for the first statement in a chain
      if (statement.getColon() !== undefined
          && previous?.getColon() !== undefined
          && statement.getColon()!.getStart().equals(previous.getColon()!.getStart())) {
        continue;
      }

      if (indent && indent > 0 && indent !== position.getCol()) {
        const expected = indent - 1;
        const edits = [EditHelper.replaceRange(file, new Position(position.getRow(), 1), position, " ".repeat(expected))];
        const delta = indent - position.getCol();
        const lastRow = this.lastRow(statements, index);
        for (let row = position.getRow() + 1; row <= lastRow; row++) {
          const line = getCachedRawRows(file)[row - 1];
          const spaces = line.search(/\S/);
          if (spaces < 0 || line.startsWith("*")) {
            continue;
          }
          // Moving a multiplication operator into column one would turn it into a comment.
          const shifted = Math.max(line[spaces] === "*" ? 1 : 0, spaces + delta);
          if (shifted !== spaces) {
            edits.push(EditHelper.replaceRange(file, new Position(row, 1), new Position(row, spaces + 1), " ".repeat(shifted)));
          }
        }
        const fix = mergeEdits(file, edits);
        const message = "Indentation problem, expected " + expected + " spaces";
        const issue = Issue.atPosition(file, position, message, this.getMetadata().key, this.conf.severity, fix);
        ret.push(issue);
        if (ret.length >= max) {
          break;
        }
      }

      previous = statement;
    }

    return ret;
  }

  private checkComment(file: ABAPFile, row: number, indent: number | undefined): Issue | undefined {
    if (indent === undefined || indent < 1) {
      return undefined;
    }
    // the column of the token is not correct if there are blanks behind the comment
    const start = new Position(row, getCachedRawRows(file)[row - 1].search(/\S/) + 1);
    if (start.getCol() === indent) {
      return undefined;
    }
    const fix = EditHelper.replaceRange(file, new Position(row, 1), start, " ".repeat(indent - 1));
    const message = "Indentation problem, expected " + (indent - 1) + " spaces";
    return Issue.atPosition(file, start, message, this.getMetadata().key, this.conf.severity, fix);
  }

  // The parser splits a chain at commas and lists comments separately.
  private lastRow(statements: readonly StatementNode[], index: number): number {
    const colon = statements[index].getColon();
    let last = statements[index];
    if (colon) {
      for (let i = index + 1; i < statements.length; i++) {
        const next = statements[i];
        if (next.get() instanceof Comment) {
          continue;
        } else if (!next.getColon()?.getStart().equals(colon.getStart())) {
          break;
        }
        last = next;
      }
    }
    return last.getLastToken().getRow();
  }
}