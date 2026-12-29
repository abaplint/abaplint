import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {MacroCall, MacroContent, MacroRecursion, Unknown} from "../abap/2_statements/statements/_statement";
import {ExpressionNode, StatementNode, StructureNode, TokenNode} from "../abap/nodes";
import {isComponentName} from "./_type_lookup";
import {structurePath} from "./_structure_path";
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";

export class TableExpressionAfterSplitConf extends BasicRuleConfig {
}

// exception classes which catch CX_SY_ITAB_LINE_NOT_FOUND
const CATCHING = ["CX_SY_ITAB_LINE_NOT_FOUND", "CX_SY_ITAB_ERROR", "CX_DYNAMIC_CHECK", "CX_ROOT"];

interface IRead {
  token: AbstractToken;
  name: string;
}

export class TableExpressionAfterSplit extends ABAPRule {
  private conf = new TableExpressionAfterSplitConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "table_expression_after_split",
      title: "Table expression after SPLIT",
      shortDescription: `Reports a numeric table index on a table filled by SPLIT INTO TABLE, which can be empty`,
      extendedInformation: `SPLIT of an empty string gives an empty table, a table expression itab[ 1 ] then raises
CX_SY_ITAB_LINE_NOT_FOUND.

Reported is itab[ n ], n an integer literal, and itab[ lines( itab ) ], where itab is a variable declared in the
method, form or function module, the last statement before the read that uses itab is SPLIT ... INTO TABLE itab,
and the SPLIT is at the same or an outer block level of the read.

Not reported:

* the table expression with OPTIONAL or DEFAULT, inside line_exists( ) or line_index( ), or in ASSIGN
* a statement which uses itab elsewhere, eg. COND #( WHEN itab IS NOT INITIAL THEN itab[ 1 ] )
* any use of itab between the SPLIT and the read, eg. IF itab IS INITIAL. RETURN. ENDIF., CHECK itab IS NOT INITIAL,
  IF line_exists( itab[ 1 ] ), APPEND, INSERT or LOOP AT itab
* the read in TRY with CATCH cx_sy_itab_line_not_found, cx_sy_itab_error, cx_dynamic_check or cx_root
* procedures containing macros`,
      tags: [RuleTag.SingleFile],
      badExample: `SPLIT iv_text AT ';' INTO TABLE DATA(lt_parts).
DATA(lv_first) = lt_parts[ 1 ].`,
      goodExample: `SPLIT iv_text AT ';' INTO TABLE DATA(lt_parts).
DATA(lv_first) = VALUE #( lt_parts[ 1 ] OPTIONAL ).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: TableExpressionAfterSplitConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const structure = file.getStructure();
    if (structure === undefined) {
      return [];
    }

    const procedures = structure.findAllStructuresMulti([Structures.Method, Structures.Form, Structures.FunctionModule]);
    for (const procedure of procedures) {
      const statements = procedure.findAllStatementNodes();
      if (statements.some(s => s.get() instanceof MacroCall || s.get() instanceof MacroContent
          || s.get() instanceof MacroRecursion || s.get() instanceof Unknown)) {
        continue;
      }
      const locals = this.findLocals(procedure);

      for (const statement of statements) {
        if (statement.get() instanceof Statements.Assign) {
          continue;
        }
        const reads = this.findReads(statement).filter(r => locals.has(r.name));
        for (const read of reads) {
          if (this.otherUse(statement, read.name, reads) || this.afterSplit(procedure, statement, read.name) === false) {
            continue;
          }
          const message = `${read.token.getStr()} is filled by SPLIT and can be empty, `
            + `the table expression then raises CX_SY_ITAB_LINE_NOT_FOUND`;
          issues.push(Issue.atToken(file, read.token, message, this.getMetadata().key, this.conf.severity));
        }
      }
    }

    return issues;
  }

  /////////////////////////////////

  /** names declared by DATA or DATA( ) in the procedure, upper case */
  private findLocals(procedure: StructureNode): Set<string> {
    const ret = new Set<string>();
    for (const data of procedure.findAllStatements(Statements.Data)) {
      const name = data.findDirectExpression(Expressions.DataDefinition)?.findDirectExpression(Expressions.DefinitionName);
      if (name) {
        ret.add(name.concatTokens().toUpperCase());
      }
    }
    for (const inline of procedure.findAllExpressionsRecursive(Expressions.InlineData)) {
      const name = inline.findDirectExpression(Expressions.TargetField);
      if (name) {
        ret.add(name.concatTokens().toUpperCase());
      }
    }
    return ret;
  }

  /** itab[ n ] and itab[ lines( itab ) ] in the statement */
  private findReads(statement: StatementNode): IRead[] {
    const ret: IRead[] = [];
    const walk = (node: ExpressionNode | StatementNode, ancestors: (ExpressionNode | StatementNode)[]) => {
      for (const child of node.getChildren()) {
        if (!(child instanceof ExpressionNode)) {
          continue;
        }
        if (child.get() instanceof Expressions.FieldChain) {
          const read = this.checkChain(child);
          if (read && this.guardedByExpression([...ancestors, node], child) === false) {
            ret.push(read);
          }
        }
        walk(child, [...ancestors, node]);
      }
    };
    walk(statement, []);
    return ret;
  }

  private checkChain(chain: ExpressionNode): IRead | undefined {
    const children = chain.getChildren();
    const field = children[0];
    const expression = children[1];
    if (!(field instanceof ExpressionNode) || !(field.get() instanceof Expressions.SourceField)
        || !(expression instanceof ExpressionNode) || !(expression.get() instanceof Expressions.TableExpression)) {
      return undefined;
    }
    const inner = expression.getChildren();
    const index = inner[1];
    if (inner.length !== 3 || !(index instanceof ExpressionNode) || !(index.get() instanceof Expressions.Source)) {
      return undefined;
    }

    const name = field.concatTokens().toUpperCase();
    const integer = index.getChildren().length === 1
      ? index.findDirectExpression(Expressions.Constant)?.findDirectExpression(Expressions.Integer) : undefined;
    const text = index.concatTokens().toUpperCase().replace(/\s+/g, " ");
    if ((integer !== undefined && /^\d+$/.test(integer.concatTokens()) && integer.concatTokens() !== "0")
        || text === `LINES( ${name} )`) {
      return {token: field.getFirstToken(), name};
    }
    return undefined;
  }

  /** inside line_exists( ) or line_index( ), or followed by OPTIONAL or DEFAULT */
  private guardedByExpression(ancestors: (ExpressionNode | StatementNode)[], chain: ExpressionNode): boolean {
    const path = [...ancestors, chain];
    for (let i = 0; i < path.length; i++) {
      const node = path[i];
      if (node instanceof ExpressionNode && node.get() instanceof Expressions.MethodCall
          && ["LINE_EXISTS", "LINE_INDEX"].includes(node.getFirstToken().getStr().toUpperCase())) {
        return true;
      }
      const next = path[i + 1];
      if (next instanceof ExpressionNode && next.get() instanceof Expressions.Source) {
        const children = node.getChildren();
        const after = children[children.indexOf(next) + 1];
        if (after instanceof TokenNode && ["OPTIONAL", "DEFAULT"].includes(after.getFirstToken().getStr().toUpperCase())) {
          return true;
        }
      }
    }
    return false;
  }

  /** the statement uses the table elsewhere than in the reads */
  private otherUse(statement: StatementNode, name: string, reads: IRead[]): boolean {
    const tokens = statement.getTokens();
    const allowed = new Set<AbstractToken>(reads.map(r => r.token));
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].getStr().toUpperCase() !== name || isComponentName(tokens, i) || allowed.has(tokens[i])) {
        continue;
      }
      // itab[ lines( itab ) ]
      if (tokens[i - 1]?.getStr() === "(" && tokens[i - 2]?.getStr().toUpperCase() === "LINES"
          && tokens[i - 3]?.getStr() === "[" && allowed.has(tokens[i - 4])) {
        continue;
      }
      return true;
    }
    return false;
  }

  /** the last use of the table before the statement, at the same or an outer block level, is SPLIT INTO TABLE */
  private afterSplit(procedure: StructureNode, statement: StatementNode, name: string): boolean {
    const path = structurePath(procedure, statement);
    if (path === undefined) {
      return false;
    }

    let split = false;
    for (let i = 0; i < path.length; i++) {
      const container = path[i];
      const child = path[i + 1] ?? statement;

      if (container.get() instanceof Structures.Try && child.get() instanceof Structures.Body && this.catches(container)) {
        return false;
      }

      for (const sibling of container.getChildren()) {
        if (sibling === child) {
          break;
        }
        const content = sibling instanceof StructureNode && sibling.get() instanceof Structures.Normal
          ? sibling.getFirstChild() : sibling;
        if (content instanceof StatementNode && this.isSplit(content, name)) {
          split = true;
        } else if ((sibling instanceof StatementNode || sibling instanceof StructureNode) && this.uses(sibling, name)) {
          split = false;
        }
      }
    }
    return split;
  }

  private catches(tryNode: StructureNode): boolean {
    for (const c of tryNode.findDirectStructures(Structures.Catch)) {
      const names = c.findDirectStatement(Statements.Catch)?.findDirectExpressions(Expressions.ClassName) ?? [];
      if (names.some(n => CATCHING.includes(n.concatTokens().toUpperCase()))) {
        return true;
      }
    }
    return false;
  }

  /** SPLIT ... INTO TABLE itab or INTO TABLE DATA(itab) */
  private isSplit(statement: StatementNode, name: string): boolean {
    if (!(statement.get() instanceof Statements.Split) || statement.findDirectTokenByText("TABLE") === undefined) {
      return false;
    }
    const target = statement.findDirectExpression(Expressions.Target)?.concatTokens().toUpperCase().replace(/\s+/g, "");
    if (target !== name && target !== `DATA(${name})`) {
      return false;
    }
    // the source and separator do not use the table
    const tokens = statement.getTokens();
    return tokens.filter((t, i) => t.getStr().toUpperCase() === name && !isComponentName(tokens, i)).length === 1;
  }

  private uses(node: StatementNode | StructureNode, name: string): boolean {
    const statements = node instanceof StatementNode ? [node] : node.findAllStatementNodes();
    for (const s of statements) {
      const tokens = s.getTokens();
      if (tokens.some((t, i) => t.getStr().toUpperCase() === name && !isComponentName(tokens, i))) {
        return true;
      }
    }
    return false;
  }
}
